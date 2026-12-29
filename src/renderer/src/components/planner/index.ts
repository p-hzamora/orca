/**
 * Public API of the planner feature. Outside code imports only from here, except the app shell,
 * which lazy-loads `PlannerPage` by file path so the page's code loads on first open.
 */
export { PlannerButton } from './PlannerButton'
export { guardPlannerLeave } from './lib/unsaved-changes'
export { PlannerPlanBadge } from './ui/PlannerPlanBadge'
export { PlannerPlanMenuItem } from './board/PlannerPlanMenuItem'
export { isPlanId, planIdFrom, withPlannerPlan } from './lib/plan-handoff'
export { isPlannerPlanWorkspace, refusePlannerPlanDelete } from './lib/plan-delete-guard'
export { PlannerIcon } from './ui/PlannerIcon'
