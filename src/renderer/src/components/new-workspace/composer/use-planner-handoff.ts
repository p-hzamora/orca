import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { isProgramId, programIdFrom } from '@/components/planner'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { PlannerHandoff } from '@/lib/work-items/planner-handoff-prompt'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { NewWorkspaceComposerCardProps } from './new-workspace-composer-card-props'

export type PlannerHandoffControl = {
  checked: boolean
  disabledReason: string | null
  onChange: (next: boolean) => void
  /** The program the workspace coordinates; shown while the switch is on. */
  program: {
    id: string
    idProblem: string | null
    onIdChange: (id: string) => void
    folder: string
    onFolderChange: (folder: string) => void
    hitl: boolean
    onHitlChange: (hitl: boolean) => void
  }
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
  | 'name'
> & { linkedWorkItem?: unknown }

/**
 * "Plan with Planner": the new workspace coordinates an orca-planner program. The program starts
 * empty and is bound to the workspace; the agent turns the task into its first plan.
 */
export function usePlannerHandoff(
  agent: TuiAgent | null,
  target: HandoffTarget
): { control: PlannerHandoffControl | undefined; option: PlannerHandoff | undefined } {
  const t = useTranslate()
  const plannerFolder = usePlannerProjectFolder()
  const [checked, setChecked] = useState(false)
  // Null until the user edits a field, so the defaults follow the selected repo and name.
  const [typedId, setTypedId] = useState<string | null>(null)
  const [typedFolder, setTypedFolder] = useState<string | null>(null)
  const [hitl, setHitl] = useState(true)
  const selected = target.projectOptions?.find((option) => option.id === target.selectedProjectId)
  // Why: /orca-planner is a Claude Code skill, and folder workspaces take another submit path.
  if (agent !== 'claude' || selected?.kind === 'project-group') {
    return { control: undefined, option: undefined }
  }
  const repoPath = selected?.kind === 'project' ? selected.repo?.path : undefined
  const folder = (typedFolder ?? plannerFolder ?? repoPath ?? '').trim()
  const id = typedId ?? programIdFrom(target.name || target.note.split('\n')[0] || '')
  const hostId = target.selectedRepoExecutionHostId
  // The Planner store lives on this computer, so an agent on another host could not reach it.
  const local =
    (!hostId || hostId === LOCAL_EXECUTION_HOST_ID) && !target.selectedEphemeralVmRecipeId
  const hasTask = Boolean(target.linkedWorkItem) || target.note.trim() !== ''
  const disabledReason = !local
    ? t('components.newWorkspace.plannerHandoff.remote', 'The Planner runs on this computer only.')
    : !hasTask
      ? t('components.newWorkspace.plannerHandoff.noTask', 'Link a task or add a note to plan.')
      : null
  const idProblem = !isProgramId(id)
    ? t(
        'components.newWorkspace.plannerHandoff.badId',
        'Use lower-case letters, digits, dots, dashes or underscores.'
      )
    : null
  const ready = checked && !disabledReason && !idProblem && folder !== ''
  return {
    control: {
      checked: checked && !disabledReason,
      disabledReason,
      onChange: setChecked,
      program: {
        id,
        idProblem,
        onIdChange: setTypedId,
        folder,
        onFolderChange: setTypedFolder,
        hitl,
        onHitlChange: setHitl
      }
    },
    option: ready ? { projectFolder: folder, programId: id, hitl } : undefined
  }
}
