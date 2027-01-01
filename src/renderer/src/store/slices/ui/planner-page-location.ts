/** Where the Planner page is, as recorded in app back/forward history. */
export type PlannerPageLocation = {
  tab: 'workflows' | 'steps' | 'planner'
  /** Undefined until a plan is picked; null is the group of tasks outside any plan. */
  planId?: string | null
  /** The opened task; absent while the plan's tasks are shown. */
  taskId?: string | null
  /** The `id` or `id@version` open on the Workflows tab; absent while its list is shown. */
  workflow?: string
}

export function plannerHistoryKey(location: PlannerPageLocation): string {
  const { tab, planId, taskId, workflow } = location
  const opened = tab === 'workflows' ? workflow : undefined
  return `view:planner-page:${JSON.stringify([tab, planId, taskId ?? null, opened ?? null])}`
}

export type PlannerHistoryEntry = {
  kind: 'planner-page'
  location: PlannerPageLocation
}
