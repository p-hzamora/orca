import type { Workflow, WorkflowShow } from '#shared/planner/planner-types'
import { startsAlone } from '../domain/startable'
import { useCli, type Query } from '../lib/use-cli'

export type WorkflowCatalog = {
  readonly list: Query<{ workflows: WorkflowShow[] }>
  /** The workflow chosen, with its versions; the first one a task can start until one is picked. */
  readonly entry: WorkflowShow | undefined
  /** The chosen version's definition (an older one is read on demand). */
  readonly chosen: Workflow | undefined
  readonly versionLoading: boolean
}

/** The workflows a new task can use and the definition of the chosen version. */
export function useWorkflowCatalog(options: {
  workflowId: string | null
  version: number | null
}): WorkflowCatalog {
  const { workflowId, version } = options
  const list = useCli<{ workflows: WorkflowShow[] }>(['workflow', 'list'])
  const workflows = list.data?.workflows ?? []
  const entry = workflows.find((w) =>
    workflowId === null ? startsAlone(w.workflow) : w.workflow.id === workflowId
  )
  const older = entry !== undefined && version !== null && version !== entry.workflow.version
  // `workflow list` carries the latest version only.
  const detail = useCli<WorkflowShow>(
    older ? ['workflow', 'show', `${entry.workflow.id}@${version}`] : null
  )
  return {
    list,
    entry,
    chosen: older ? detail.data?.workflow : entry?.workflow,
    versionLoading: older && detail.data === undefined && detail.error === undefined
  }
}
