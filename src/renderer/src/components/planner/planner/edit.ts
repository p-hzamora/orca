/** Edit a plan by recreating it: eligibility rules and CLI argv. Pure, no I/O. */
import type { Plan, PlanEvent } from '../../../../../shared/planner/planner-types'

export type PlanSpec = {
  readonly id: string
  readonly request: string
  readonly workflow: string
  readonly params: Readonly<Record<string, string>>
  readonly hitl: boolean
}

export type EditEligibility =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reasonKey: string; readonly reasonDefault: string }

const EDITABLE_KINDS: ReadonlySet<string> = new Set(['created', 'task_added', 'sealed', 'skipped'])

export const STARTED_REASON = {
  reasonKey: 'planner.edit.startedReason',
  reasonDefault: 'A task has started; a plan can be edited only before any task starts.'
} as const
export const MANUAL_REASON = {
  reasonKey: 'planner.edit.manualReason',
  reasonDefault: 'Manual plans cannot be recreated'
} as const

export class ManualPlanError extends Error {
  readonly code = 'manual_plan'
}

/** True when no worker touched the plan: setup events, or a decision a rule made on its own. */
function beforeStart(e: PlanEvent): boolean {
  return EDITABLE_KINDS.has(e.kind) || (e.kind === 'decided' && e.detail?.by === 'rule')
}

export function editEligibility(
  events: readonly PlanEvent[],
  plan: Pick<Plan, 'workflow'>
): EditEligibility {
  if (!events.every(beforeStart)) {
    return { allowed: false, ...STARTED_REASON }
  }
  if (plan.workflow === null) {
    return { allowed: false, ...MANUAL_REASON }
  }
  return { allowed: true }
}

export function toPlanSpec(plan: Plan): PlanSpec {
  if (plan.workflow === null) {
    throw new ManualPlanError(MANUAL_REASON.reasonDefault)
  }
  return {
    id: plan.id,
    request: plan.request,
    workflow: plan.workflow,
    params: { ...plan.params },
    hitl: plan.hitl
  }
}

export function createArgs(spec: PlanSpec): string[] {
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
  return ['plan', 'delete', id, '--force', '--yes']
}

export function isSameSpec(a: PlanSpec, b: PlanSpec): boolean {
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
