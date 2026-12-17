/** Edit a task by recreating it: eligibility rules and CLI argv. Pure, no I/O. */
import type { Task, TaskEvent } from '../../../../../shared/planner/planner-types'

export type TaskSpec = {
  readonly id: string
  readonly request: string
  readonly workflow: string
  readonly params: Readonly<Record<string, string>>
  readonly hitl: boolean
}

export type EditEligibility =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reasonKey: string; readonly reasonDefault: string }

const EDITABLE_KINDS: ReadonlySet<string> = new Set(['created', 'step_added', 'sealed', 'skipped'])

export const STARTED_REASON = {
  reasonKey: 'planner.edit.startedReason',
  reasonDefault: 'A step has started; a task can be edited only before any step starts.'
} as const
export const MANUAL_REASON = {
  reasonKey: 'planner.edit.manualReason',
  reasonDefault: 'Manual tasks cannot be recreated'
} as const

export class ManualTaskError extends Error {
  readonly code = 'manual_task'
}

/** True when no worker touched the task: setup events, or a decision a rule made on its own. */
function beforeStart(e: TaskEvent): boolean {
  return EDITABLE_KINDS.has(e.kind) || (e.kind === 'decided' && e.detail?.by === 'rule')
}

export function editEligibility(
  events: readonly TaskEvent[],
  task: Pick<Task, 'workflow'>
): EditEligibility {
  if (!events.every(beforeStart)) {
    return { allowed: false, ...STARTED_REASON }
  }
  if (task.workflow === null) {
    return { allowed: false, ...MANUAL_REASON }
  }
  return { allowed: true }
}

export function toTaskSpec(task: Task): TaskSpec {
  if (task.workflow === null) {
    throw new ManualTaskError(MANUAL_REASON.reasonDefault)
  }
  return {
    id: task.id,
    request: task.request,
    workflow: task.workflow,
    params: { ...task.params },
    hitl: task.hitl
  }
}

export function createArgs(spec: TaskSpec): string[] {
  const args = ['plan', 'create', spec.id, '@file:request.md', '--workflow', spec.workflow]
  for (const [k, v] of Object.entries(spec.params)) {
    if (v !== '') {
      args.push('--param', `${k}=${v}`)
    }
  }
  args.push(spec.hitl ? '--hitl' : '--no-hitl', '--yes')
  return args
}

export function deleteArgs(id: string): string[] {
  return ['task', 'delete', id, '--force', '--yes']
}

export function isSameSpec(a: TaskSpec, b: TaskSpec): boolean {
  const keys = Object.keys(a.params)
  return (
    a.id === b.id &&
    a.request === b.request &&
    a.workflow === b.workflow &&
    a.hitl === b.hitl &&
    keys.length === Object.keys(b.params).length &&
    keys.every((k) => a.params[k] === b.params[k])
  )
}
