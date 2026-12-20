import type { PlanSummary } from '../../../../../shared/planner/plan-list'

/** The plan's name, else its ID, so a plan is never shown blank. */
export function planLabel(plan: Pick<PlanSummary, 'plan_id' | 'name'>): string {
  const name = plan.name ?? ''
  return name.trim() !== '' ? name : plan.plan_id
}
