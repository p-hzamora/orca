import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { PlannerHandoff } from '@/lib/work-items/planner-handoff-prompt'

export type PlannerHandoffControl = {
  checked: boolean
  disabledReason: string | null
  onChange: (next: boolean) => void
}

/** The Planner project folder; null when unset or when this client has no planner bridge (web). */
function usePlannerProjectFolder(): string | null {
  const [folder, setFolder] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    Promise.resolve(window.api?.planner?.settings?.get())
      .then((settings) => {
        if (live) {
          setFolder(settings?.projectFolder ?? null)
        }
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  return folder
}

/** "Plan with Planner": the new agent plans the task with orca-planner and coordinates it. */
export function usePlannerHandoff(input: {
  agent: TuiAgent | null
  folderTarget: boolean
  hasTask: boolean
}): { control: PlannerHandoffControl | undefined; option: PlannerHandoff | undefined } {
  const t = useTranslate()
  const projectFolder = usePlannerProjectFolder()
  const [checked, setChecked] = useState(false)
  // Why: /orca-planner is a Claude Code skill, and folder workspaces take another submit path.
  if (input.agent !== 'claude' || input.folderTarget) {
    return { control: undefined, option: undefined }
  }
  const disabledReason = !projectFolder
    ? t(
        'components.newWorkspace.plannerHandoff.noProjectFolder',
        'Set a project folder on the Planner page first.'
      )
    : !input.hasTask
      ? t('components.newWorkspace.plannerHandoff.noTask', 'Link a task or add a note to plan.')
      : null
  return {
    control: { checked: checked && !disabledReason, disabledReason, onChange: setChecked },
    option: checked && !disabledReason && projectFolder ? { projectFolder } : undefined
  }
}
