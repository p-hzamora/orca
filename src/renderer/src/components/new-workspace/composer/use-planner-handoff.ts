import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { isPlanId, planIdFrom } from '@/components/planner'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { PlannerHandoff } from '@/lib/work-items/planner-handoff-prompt'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { NewWorkspaceComposerCardProps } from './new-workspace-composer-card-props'

export type PlannerHandoffControl = {
  checked: boolean
  disabledReason: string | null
  onChange: (next: boolean) => void
  /** The plan the workspace coordinates; shown while the switch is on. */
  plan: {
    id: string
    idProblem: string | null
    onIdChange: (id: string) => void
    /** The selected project's folder: its plan store is the plan's, and the board's. */
    folder: string
    hitl: boolean
    onHitlChange: (hitl: boolean) => void
    /** Without a linked task, the request the plan starts from: the composer's note. */
    request: { value: string; onChange: (value: string) => void } | null
  }
}

type HandoffTarget = Pick<
  NewWorkspaceComposerCardProps,
  | 'projectOptions'
  | 'selectedProjectId'
  | 'selectedRepoExecutionHostId'
  | 'selectedEphemeralVmRecipeId'
  | 'repoId'
  | 'note'
  | 'onNoteChange'
  | 'name'
> & { linkedWorkItem?: unknown }

/**
 * "Set as Planner": the new workspace coordinates an orca-planner plan. The plan starts
 * empty and is bound to the workspace; the agent turns the linked task, or the request typed in
 * the section, into its first plan.
 */
export function usePlannerHandoff(
  agent: TuiAgent | null,
  target: HandoffTarget
): { control: PlannerHandoffControl | undefined; option: PlannerHandoff | undefined } {
  const t = useTranslate()
  const [checked, setChecked] = useState(false)
  // Null until the user edits it, so the default follows the workspace name.
  const [typedId, setTypedId] = useState<string | null>(null)
  const [hitl, setHitl] = useState(true)
  // Why the store: a project option's `repo` can name another checkout than the selected repo.
  const repoPath = useAppStoreKey(
    'repos',
    (repos) => repos.find((r) => r.id === target.repoId)?.path
  )
  const selected = target.projectOptions?.find((option) => option.id === target.selectedProjectId)
  const plannerEnabled = useAppStoreKey('settings', (s) => s?.experimentalPlanner === true)
  // Why: /orca-planner is a Claude Code skill, and folder workspaces take another submit path.
  if (!plannerEnabled || agent !== 'claude' || selected?.kind === 'project-group') {
    return { control: undefined, option: undefined }
  }
  const folder = repoPath ?? ''
  const id = typedId ?? planIdFrom(target.name || target.note.split('\n')[0] || '')
  const hostId = target.selectedRepoExecutionHostId
  // The Planner store lives on this computer, so an agent on another host could not reach it.
  const local =
    (!hostId || hostId === LOCAL_EXECUTION_HOST_ID) && !target.selectedEphemeralVmRecipeId
  const hasTask = Boolean(target.linkedWorkItem) || target.note.trim() !== ''
  const disabledReason = !local
    ? t('components.newWorkspace.plannerHandoff.remote', 'The Planner runs on this computer only.')
    : !folder
      ? t(
          'components.newWorkspace.plannerHandoff.noFolder',
          'Pick a project with a folder on this computer.'
        )
      : null
  const idProblem = !isPlanId(id)
    ? t(
        'components.newWorkspace.plannerHandoff.badId',
        'Use lower-case letters, digits, dots, dashes or underscores.'
      )
    : null
  const ready = checked && !disabledReason && !idProblem && hasTask
  return {
    control: {
      checked: checked && !disabledReason,
      disabledReason,
      onChange: setChecked,
      plan: {
        id,
        idProblem,
        onIdChange: setTypedId,
        folder,
        hitl,
        onHitlChange: setHitl,
        request: target.linkedWorkItem
          ? null
          : { value: target.note, onChange: target.onNoteChange }
      }
    },
    option: ready ? { projectFolder: folder, planId: id, hitl } : undefined
  }
}
