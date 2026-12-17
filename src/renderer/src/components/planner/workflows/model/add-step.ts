import type {
  StepDefinitionEntry,
  WorkflowShow
} from '../../../../../../shared/planner/planner-types'
import {
  nodeFromRole,
  nodeFromStep,
  nodeFromWorkflow,
  roleOf,
  rolesOf,
  type Direction,
  type Draft,
  type DraftNode,
  type Point
} from './model'
import { workflowRef } from './subflow'

/** The node a palette ref (`step@v`, a role, or a sub-workflow) stands for; null when it is unknown. */
export function nodeForRef(
  ref: string,
  taken: string[],
  steps: StepDefinitionEntry[],
  workflows: WorkflowShow[]
): DraftNode | null {
  const sub = workflowRef(ref)
  if (sub) {
    const entry = workflows.find((w) => w.workflow.id === sub.split('@')[0])
    return entry ? nodeFromWorkflow(entry, taken, Number(sub.split('@')[1])) : null
  }
  if (roleOf(ref) !== null) {
    const role = rolesOf(steps).find((r) => r.role === roleOf(ref))
    return role ? nodeFromRole(role, taken) : null
  }
  const entry = steps.find((s) => `${s.step.id}@${s.step.version}` === ref)
  return entry ? nodeFromStep(entry.step, taken) : null
}

/** Next free spot beside the flow, after its last column (or row when laid sideways). */
export function nextSpot(draft: Draft, positions: Record<string, Point>, dir: Direction): Point {
  const xs = draft.nodes.map((m) => positions[m.id]).filter(Boolean)
  return dir === 'TB'
    ? {
        x: Math.max(0, ...xs.map((p) => p.x)) + 200,
        y: xs.length ? Math.min(...xs.map((p) => p.y)) : 0
      }
    : {
        x: xs.length ? Math.min(...xs.map((p) => p.x)) : 0,
        y: Math.max(0, ...xs.map((p) => p.y)) + 120
      }
}
