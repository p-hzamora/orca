import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry } from '../../../../../shared/planner/planner-types'
import { plannerClient, toCliError } from '../lib'
import { toastError, toastOk } from '../lib/toasts'

type SavedStep = StepDefinitionEntry & { outcome?: string }

export type SaveStep = {
  save: () => Promise<void>
  saving: boolean
  /** Set by the first save attempt; the form shows its problems from then on. */
  attempted: boolean
  /** Problems the CLI reported on the last save. */
  serverProblems: string[]
}

/**
 * Saves a step through the CLI: refuses while the form has problems, validates the YAML, then
 * creates or edits it in the chosen store and says how it went.
 */
export function useSaveStep({
  id,
  yaml,
  problems,
  creating,
  store,
  onSaved
}: {
  id: string
  yaml: string
  problems: string[]
  creating: boolean
  store: 'project' | 'user'
  onSaved: (id: string) => void
}): SaveStep {
  const t = useTranslate()
  const [saving, setSaving] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [serverProblems, setServerProblems] = useState<string[]>([])

  const save = async (): Promise<void> => {
    setAttempted(true)
    if (problems.length > 0) {
      return
    }
    setSaving(true)
    setServerProblems([])
    const files = { 'step.yaml': yaml }
    try {
      await plannerClient(['step-definition', 'validate', '@file:step.yaml'], { files })
      const saved = await plannerClient<SavedStep>(
        [
          'step-definition',
          creating ? 'create' : 'edit',
          id,
          '--from',
          '@file:step.yaml',
          ...(store === 'user' ? ['--user'] : []),
          '--yes'
        ],
        { files }
      )
      const ref = `${saved.step.id}@${saved.step.version}`
      toastOk(
        saved.outcome === 'versioned'
          ? t(
              'planner.steps.savedVersioned',
              'Saved {{value0}}: the earlier version is pinned, so this is a new one',
              { value0: ref }
            )
          : saved.outcome === 'unchanged'
            ? t('planner.steps.unchanged', '{{value0}} is unchanged', { value0: ref })
            : t('planner.steps.saved', 'Saved {{value0}}', { value0: ref })
      )
      setSaving(false)
      onSaved(saved.step.id)
    } catch (error) {
      setSaving(false)
      const cli = toCliError(error)
      const found = cli.metadata?.problems
      setServerProblems(Array.isArray(found) ? found.map(String) : [])
      toastError(cli)
    }
  }

  return { save, saving, attempted, serverProblems }
}
