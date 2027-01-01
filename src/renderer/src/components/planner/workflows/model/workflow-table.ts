import type { RailPageSort } from '@/components/rail-page/RailPageSortHeader'
import type { WorkflowShow } from '#shared/planner/planner-types'
import { workflowsNesting } from '../../domain/step-users'

export type WorkflowColumn = 'name' | 'usedBy' | 'tasks' | 'store' | 'version'

export type WorkflowSort = RailPageSort<WorkflowColumn>

export type WorkflowRow = {
  id: string
  description: string
  /** The workflows that run its latest version. */
  usedBy: string[]
  tasks: number
  layer: string
  version: number
  status: string
}

export function toRow({ workflow, layer, pinned_by, stats }: WorkflowShow): WorkflowRow {
  return {
    id: workflow.id,
    description: workflow.description,
    usedBy: workflowsNesting(pinned_by).map((user) => user.name),
    tasks: stats.started,
    layer,
    version: workflow.version,
    status: workflow.status
  }
}

const COMPARE: Record<WorkflowColumn, (a: WorkflowRow, b: WorkflowRow) => number> = {
  name: () => 0,
  usedBy: (a, b) => a.usedBy.length - b.usedBy.length,
  tasks: (a, b) => a.tasks - b.tasks,
  store: (a, b) => a.layer.localeCompare(b.layer),
  version: (a, b) => a.version - b.version
}

/** Equal rows stay in name order. */
export function sortRows(rows: readonly WorkflowRow[], sort: WorkflowSort): WorkflowRow[] {
  const turn = sort.direction === 'asc' ? 1 : -1
  return rows.toSorted((a, b) => {
    const byName = a.id.localeCompare(b.id)
    return sort.field === 'name' ? turn * byName : turn * COMPARE[sort.field](a, b) || byName
  })
}
