/** Whether a workflow can be a task by itself, or only runs inside another workflow. */
import type { Workflow } from '#shared/planner/planner-types'

/** The inputs only an enclosing workflow can give; a task gives its request. */
export function neededInputs(workflow: Pick<Workflow, 'inputs'>): string[] {
  return (workflow.inputs ?? []).filter((name) => name !== 'request')
}

export function startsAlone(workflow: Pick<Workflow, 'inputs'>): boolean {
  return neededInputs(workflow).length === 0
}
