/**
 * Public API of the planner feature. Outside code imports only from here, except the app shell,
 * which lazy-loads `PlannerPage` by file path so the page's code loads on first open.
 */
export { PlannerButton } from './PlannerButton'
export { guardPlannerLeave } from './lib/unsaved-changes'
export { PlannerProgramBadge } from './ui/PlannerProgramBadge'
export { isProgramId, programIdFrom, withPlannerProgram } from './lib/program-handoff'
export { isPlannerProgramWorkspace, refusePlannerProgramDelete } from './lib/program-delete-guard'
export { PlannerIcon } from './ui/PlannerIcon'
