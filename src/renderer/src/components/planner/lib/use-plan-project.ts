import { useEffect } from 'react'
import type { TaskSummary } from '#shared/planner/planner-types'
import { refreshPlanBindings, usePlanBindings } from './plan-bindings'
import { useCli } from './use-cli'
import { findWorkspace, useLocalWorkspaces } from './use-local-workspaces'

/** The folder a plan's new tasks run in, or null until the plan has a workspace. */
export function usePlanProject(planId: string): string | null {
  const bound = usePlanBindings().find((binding) => binding.plan === planId)?.worktree
  const workspaces = useLocalWorkspaces()
  const list = useCli<{ tasks: TaskSummary[] }>(['task', 'list'])
  useEffect(() => {
    void refreshPlanBindings()
  }, [planId])
  const workspace = bound === undefined ? undefined : findWorkspace(workspaces, bound)
  if (workspace) {
    return workspace.projectPaths[0]
  }
  const shared = new Set(
    (list.data?.tasks ?? []).flatMap((task) =>
      task.plan_id === planId && task.project ? [task.project] : []
    )
  )
  return shared.size === 1 ? [...shared][0] : null
}
