import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { run } from './planner-client'
import { readPlanBindings } from './plan-bindings'

type PlanProgress = { order?: unknown; done?: unknown }

/** A plan is running while it has tasks and they are not all done; an empty one runs nothing. */
async function isRunning(plan: string): Promise<boolean> {
  try {
    const shown = await run<PlanProgress>(['plan', 'show', plan], { quiet: true })
    return Array.isArray(shown.order) && shown.order.length > 0 && shown.done !== true
  } catch {
    // Without a readable plan (CLI missing, store moved) nothing proves it runs.
    return false
  }
}

/** Synchronous: whether any of these workspaces is bound to a plan, so the async check is worth it. */
export function isPlannerPlanWorkspace(worktreeIds: readonly string[]): boolean {
  return readPlanBindings().some((binding) => worktreeIds.includes(binding.worktree))
}

/**
 * Refuses deleting workspaces that coordinate a running Planner plan: their coordinator and
 * workers would lose the workspace mid-task. True, with a toast naming them, when it refused.
 */
export async function refusePlannerPlanDelete(worktreeIds: readonly string[]): Promise<boolean> {
  const bound = readPlanBindings().filter((binding) => worktreeIds.includes(binding.worktree))
  const running = (
    await Promise.all(bound.map(async (b) => ((await isRunning(b.plan)) ? b.plan : null)))
  ).filter((plan) => plan !== null)
  if (running.length === 0) {
    return false
  }
  toast.error(
    translate('planner.deleteGuard.title', 'This workspace is still running plan {{value0}}', {
      value0: running.join(', ')
    }),
    {
      description: translate(
        'planner.deleteGuard.body',
        'Finish or delete its tasks on the Planner board, then delete the workspace.'
      )
    }
  )
  return true
}
