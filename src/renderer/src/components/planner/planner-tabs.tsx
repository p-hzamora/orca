import { lazy, type ComponentType } from 'react'

export type PlannerTabId = 'workflows' | 'steps' | 'planner'

export type PlannerTab = {
  id: PlannerTabId
  labelKey: string
  labelDefault: string
  Panel: ComponentType
}

/** Feature plans replace a tab's `Panel` file; the foundation ships empty states. */
export const PLANNER_TABS: readonly PlannerTab[] = [
  {
    id: 'workflows',
    labelKey: 'planner.tabs.workflows',
    labelDefault: 'Workflows',
    Panel: lazy(() => import('./panels/WorkflowsPanel'))
  },
  {
    id: 'steps',
    labelKey: 'planner.tabs.steps',
    labelDefault: 'Steps',
    Panel: lazy(() => import('./panels/StepsPanel'))
  },
  {
    id: 'planner',
    labelKey: 'planner.tabs.planner',
    labelDefault: 'Planner',
    Panel: lazy(() => import('./panels/BoardPanel'))
  }
]
