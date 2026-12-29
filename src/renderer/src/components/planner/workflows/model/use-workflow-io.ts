import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { IncompleteStep, StepDefinitionEntry } from '#shared/planner/planner-types'
import { run, toCliError } from '../../lib/planner-client'
import { toastError, toastOk } from '../../lib/toasts'
import { problems, toYaml, type Draft } from './model'
import { fillPrompt } from './prompt-fill'
import {
  allIssues,
  deleteWorkflow,
  saveWorkflow,
  validateDraft,
  type Issue,
  type Scope
} from './workflow-actions'

type Args = {
  draft: Draft | null
  dirty: boolean
  setDirty: (dirty: boolean) => void
  setIssues: (issues: Issue[] | null) => void
  onUnhide: () => void
  gaps: IncompleteStep[]
  knownIds: string[]
  /** Where a new workflow is saved, or null when an existing one is edited. */
  freshScope: Scope | null
  layer: string | undefined
  /** The version on screen; undefined for a new workflow. */
  version: number | undefined
  refetchList: () => Promise<void>
  refetchShow: () => Promise<void>
  refetchSteps: () => Promise<void>
  onSaved: (id: string) => void
  onDeleted: () => void
}

/** Validating, saving, deleting and prompt-filling against the CLI. */
export function useWorkflowIo(a: Args) {
  const t = useTranslate()
  const { draft, dirty, setIssues, gaps } = a
  const checks = useRef(0)
  const [checking, setChecking] = useState(false)
  const [deleting, setDeleting] = useState<{ id: string; busy: boolean } | null>(null)
  const incompleteIssues = (d: Draft): Issue[] => problems(d, gaps).slice(problems(d).length)

  const validate = async ({ live = false } = {}): Promise<boolean> => {
    if (!draft) {
      return false
    }
    const id = ++checks.current
    if (!live) {
      a.onUnhide()
    }
    const local = problems(draft)
    if (local.length && !live) {
      setIssues([...local, ...incompleteIssues(draft)])
      return false
    }
    setChecking(true)
    const result = await validateDraft(draft, live)
    if (id === checks.current) {
      setChecking(false)
    }
    if (result.ok) {
      if (id !== checks.current) {
        return !local.length
      }
      const found = [...local, ...incompleteIssues(draft)]
      setIssues(found.length ? found : local)
      if (!live) {
        toastOk(t('planner.workflows.valid', '{{value0}} is valid', { value0: draft.id }))
      }
      return !local.length
    }
    if (id !== checks.current) {
      return false
    }
    setIssues([...allIssues(draft, result.issues), ...incompleteIssues(draft)])
    if (!live) {
      toastError(result.error)
    }
    return false
  }

  const checkLive = useEffectEvent(() => void validate({ live: true }))
  const yamlText = draft ? toYaml(draft) : ''
  useEffect(() => {
    if (!yamlText || !dirty) {
      return
    }
    const timer = setTimeout(checkLive, 700)
    return () => clearTimeout(timer)
  }, [yamlText, dirty])

  const store = (saved: Draft, newVersion = false): ReturnType<typeof saveWorkflow> =>
    saveWorkflow(saved, {
      known: a.knownIds.includes(saved.id),
      version: a.version,
      scope: a.freshScope ?? (a.layer === 'user' ? 'user' : 'project'),
      newVersion
    })

  const save = async ({ newVersion = false } = {}): Promise<void> => {
    if (!draft || !(await validate())) {
      return
    }
    const outcome = await store(draft, newVersion).then(
      (saved) => ({ saved }),
      (error: unknown) => ({ error: toCliError(error) })
    )
    if ('error' in outcome) {
      toastError(outcome.error)
      return
    }
    const moved = outcome.saved.outcome === 'versioned'
    toastOk(
      moved
        ? t('planner.workflows.savedVersion', 'Saved {{value0}} as version {{value1}}', {
            value0: draft.id,
            value1: outcome.saved.workflow.version
          })
        : t('planner.workflows.saved', 'Saved {{value0}}', { value0: draft.id })
    )
    a.setDirty(false)
    // Saved in place, the version on screen stays open, even when it is not the latest.
    if (moved || a.freshScope) {
      a.onSaved(draft.id)
    }
    await Promise.all([a.refetchList(), a.refetchShow(), a.refetchSteps()])
  }

  /** Saves a draft that only moved to another step; false leaves it unsaved for the user. */
  const saveRepinned = async (repinned: Draft): Promise<boolean> => {
    const error = await store(repinned).then(
      () => null,
      (e: unknown) => toCliError(e)
    )
    if (error) {
      toastError(error)
      return false
    }
    a.setDirty(false)
    await Promise.all([a.refetchList(), a.refetchShow(), a.refetchSteps()])
    return true
  }

  const removeWorkflow = async (): Promise<void> => {
    if (!deleting) {
      return
    }
    setDeleting({ ...deleting, busy: true })
    const error = await deleteWorkflow(deleting.id, a.layer === 'user' ? 'user' : 'project').then(
      () => null,
      (e: unknown) => toCliError(e)
    )
    setDeleting(null)
    if (error) {
      toastError(error)
      return
    }
    toastOk(t('planner.workflows.deleted', 'Deleted {{value0}}', { value0: deleting.id }))
    a.setDirty(false)
    setIssues(null)
    a.onDeleted()
    await a.refetchList()
  }

  const fillNodePrompt = async (
    nodeKey: string,
    stepRef: string,
    fields: { prompt: string; doneWhen: string[] }
  ): Promise<void> => {
    if (!draft) {
      return
    }
    const entry = await run<StepDefinitionEntry>(['step-definition', 'show', stepRef])
    await fillPrompt({ draft, version: a.version }, nodeKey, entry.step, fields, run)
    toastOk(
      t('planner.workflows.promptSaved', 'Saved the prompt of {{value0}}', {
        value0: entry.step.id
      })
    )
    a.setDirty(false)
    await Promise.all([a.refetchShow(), a.refetchSteps()])
  }

  return {
    checking,
    deleting,
    setDeleting,
    validate,
    save,
    saveRepinned,
    removeWorkflow,
    fillNodePrompt
  }
}
