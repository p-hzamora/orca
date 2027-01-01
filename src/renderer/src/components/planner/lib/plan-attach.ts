import { translate } from '@/i18n/i18n'
import type { TaskSummary } from '#shared/planner/planner-types'
import { refreshPlanBindings } from './plan-bindings'
import { run, toCliError } from './planner-client'
import { toastError, toastOk } from './toasts'
import type { LocalWorkspace } from './use-local-workspaces'

async function change(action: () => Promise<unknown>, done: string): Promise<boolean> {
  try {
    await action()
    toastOk(done)
    return true
  } catch (error) {
    toastError(toCliError(error))
    return false
  } finally {
    await refreshPlanBindings()
  }
}

async function bindWithTasks(planId: string, workspace: LocalWorkspace): Promise<void> {
  const { tasks } = await run<{ tasks: TaskSummary[] }>(['task', 'list'])
  // A task in another worktree of the same repository already runs here.
  const elsewhere = tasks.filter(
    (task) =>
      task.plan_id === planId &&
      (task.project === undefined || !workspace.projectPaths.includes(task.project))
  )
  await run(
    [
      'plan',
      'bind',
      planId,
      '--workspace',
      workspace.id,
      '--replace',
      ...elsewhere.flatMap((task) => ['--move-task', task.id]),
      '--yes'
    ],
    { project: workspace.projectPaths[0] }
  )
}

/**
 * Binds the plan to the workspace and gives its tasks the workspace's project; both leave the pair
 * they had. Refused while a step is claimed, or when a task has started in another project.
 */
export function attachPlan(planId: string, workspace: LocalWorkspace): Promise<boolean> {
  return change(
    () => bindWithTasks(planId, workspace),
    translate('planner.attach.done', 'Plan {{plan}} attached to {{workspace}}', {
      plan: planId,
      workspace: workspace.name
    })
  )
}

/** Forgets the plan's workspace; the workspace and the plan stay. */
export function detachPlan(planId: string): Promise<boolean> {
  return change(
    () => run(['plan', 'unbind', planId, '--yes']),
    translate('planner.attach.removed', 'Plan {{plan}} has no workspace now', { plan: planId })
  )
}
