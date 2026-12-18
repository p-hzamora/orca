/** Where the Planner page is, as recorded in app back/forward history. */
export type PlannerPageLocation = {
  tab: 'workflows' | 'steps' | 'planner'
  /** Undefined until a plan is picked; null is the group of tasks outside any plan. */
  planId?: string | null
  /** The opened task; absent while the plan's tasks are shown. */
  taskId?: string | null
  /** The `id@version` to show on the Workflows tab. */
  workflow?: string
}

export function plannerHistoryKey(location: PlannerPageLocation): string {
  const { tab, planId, taskId } = location
  return `view:planner-page:${JSON.stringify([tab, planId, taskId ?? null])}`
}

export type PlannerHistoryEntry = {
  kind: 'planner-page'
  location: PlannerPageLocation
}
