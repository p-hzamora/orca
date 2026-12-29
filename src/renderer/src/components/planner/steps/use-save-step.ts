import { useState } from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { plannerClient, toCliError } from '../lib'
import { toastError, toastOk } from '../lib/toasts'

/**
 * How a step is written: a new one, over the version that was opened, as its next version, or as
 * a separate step under another ID.
 */
export type StepWrite =
  | { how: 'create' | 'copy'; id: string; yaml: string }
  | { how: 'replace' | 'version'; id: string; version: number; yaml: string }

export type SaveStep = {
  save: (write: StepWrite) => Promise<void>
  saving: boolean
  /** Problems the CLI reported on the last save. */
  serverProblems: string[]
}

function commandOf(write: StepWrite): string[] {
  if (!('version' in write)) {
    return ['step-definition', 'create', write.id]
  }
  const edit = ['step-definition', 'edit', `${write.id}@${write.version}`]
  return write.how === 'version' ? [...edit, '--new-version'] : edit
}

/** The problem lists a refused save carries: the step's own, or those of the workflows it breaks. */
function problemsOf(metadata: Record<string, unknown> | undefined, t: Translate): string[] {
  if (Array.isArray(metadata?.problems)) {
    return metadata.problems.map(String)
  }
  const broken = metadata?.workflows
  return broken && typeof broken === 'object'
    ? Object.entries(broken).map(([workflow, found]) =>
        t('planner.steps.breaks', 'Would break {{value0}}: {{value1}}', {
          value0: workflow,
          value1: Array.isArray(found) ? found.join('; ') : String(found)
        })
      )
    : []
}

/** Validates and saves a step through the CLI, and says how it went. */
export function useSaveStep({
  store,
  onSaved
}: {
  store: 'project' | 'user'
  onSaved: (saved: StepDefinitionEntry) => void
}): SaveStep {
  const t = useTranslate()
  const [saving, setSaving] = useState(false)
  const [serverProblems, setServerProblems] = useState<string[]>([])

  const save = async (write: StepWrite): Promise<void> => {
    setSaving(true)
    setServerProblems([])
    const files = { 'step.yaml': write.yaml }
    try {
      await plannerClient(['step-definition', 'validate', '@file:step.yaml'], { files })
      const saved = await plannerClient<StepDefinitionEntry>(
        [
          ...commandOf(write),
          '--from',
          '@file:step.yaml',
          ...(store === 'user' ? ['--user'] : []),
          '--yes'
        ],
        { files }
      )
      const { id, version } = saved.step
      toastOk(
        saved.outcome === 'versioned'
          ? t('planner.steps.savedVersion', 'Saved {{value0}} as version {{value1}}', {
              value0: id,
              value1: version
            })
          : saved.outcome === 'unchanged'
            ? t('planner.steps.unchanged', '{{value0}} is unchanged', { value0: id })
            : t('planner.steps.saved', 'Saved {{value0}}', { value0: id })
      )
      setSaving(false)
      onSaved(saved)
    } catch (error) {
      setSaving(false)
      const cli = toCliError(error)
      const found = problemsOf(cli.metadata, t)
      setServerProblems(found)
      // The editor lists the problems itself; a toast would cover them.
      if (found.length === 0) {
        toastError(cli)
      }
    }
  }

  return { save, saving, serverProblems }
}
