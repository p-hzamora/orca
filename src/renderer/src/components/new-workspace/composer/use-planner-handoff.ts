import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { PlannerHandoff } from '@/lib/work-items/planner-handoff-prompt'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { NewWorkspaceComposerCardProps } from './new-workspace-composer-card-props'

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

type HandoffTarget = Pick<
  NewWorkspaceComposerCardProps,
  | 'projectOptions'
  | 'selectedProjectId'
  | 'selectedRepoExecutionHostId'
  | 'selectedEphemeralVmRecipeId'
  | 'note'
> & { linkedWorkItem?: unknown }

/** "Plan with Planner": the new agent plans the task with orca-planner and coordinates it. */
export function usePlannerHandoff(
  agent: TuiAgent | null,
  target: HandoffTarget
): { control: PlannerHandoffControl | undefined; option: PlannerHandoff | undefined } {
  const t = useTranslate()
  const projectFolder = usePlannerProjectFolder()
  const [checked, setChecked] = useState(false)
  const folderTarget =
    target.projectOptions?.find((option) => option.id === target.selectedProjectId)?.kind ===
    'project-group'
  // Why: /orca-planner is a Claude Code skill, and folder workspaces take another submit path.
  if (agent !== 'claude' || folderTarget) {
    return { control: undefined, option: undefined }
  }
  const hostId = target.selectedRepoExecutionHostId
  // The Planner store lives on this computer, so an agent on another host could not reach it.
  const local =
    (!hostId || hostId === LOCAL_EXECUTION_HOST_ID) && !target.selectedEphemeralVmRecipeId
  const hasTask = Boolean(target.linkedWorkItem) || target.note.trim() !== ''
  const disabledReason = !local
    ? t('components.newWorkspace.plannerHandoff.remote', 'The Planner runs on this computer only.')
    : !projectFolder
      ? t(
          'components.newWorkspace.plannerHandoff.noProjectFolder',
          'Set a project folder on the Planner page first.'
        )
      : !hasTask
        ? t('components.newWorkspace.plannerHandoff.noTask', 'Link a task or add a note to plan.')
        : null
  return {
    control: { checked: checked && !disabledReason, disabledReason, onChange: setChecked },
    option: checked && !disabledReason && projectFolder ? { projectFolder } : undefined
  }
}
