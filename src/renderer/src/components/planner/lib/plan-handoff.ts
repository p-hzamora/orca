import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { PlannerHandoff } from '@/lib/work-items/planner-handoff-prompt'
import { run, toCliError } from './planner-client'
import { refreshPlanBindings } from './plan-bindings'

// orca-planner's ID rule for tasks and plans.
const PLAN_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/

export function isPlanId(value: string): boolean {
  return PLAN_ID.test(value)
}

/** A plan ID from free text: lower case, words joined by dashes, at most 64 characters. */
export function planIdFrom(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 64)
    .replace(/[-._]+$/, '')
}

/**
 * Before the workspace exists: points the Planner at the chosen project folder, so the board and
 * the agent share one plan store, and creates the empty plan. Throws the CLI's error.
 */
export async function preparePlannerPlan(handoff: PlannerHandoff): Promise<void> {
  const settings = await window.api.planner.settings.get()
  if (settings.projectFolder !== handoff.projectFolder) {
    await window.api.planner.settings.set({ projectFolder: handoff.projectFolder })
  }
  await run(['plan', 'create', handoff.planId, handoff.hitl ? '--hitl' : '--no-hitl', '--yes'])
}

/** Once the workspace exists: records it as the plan's coordinator workspace. */
export async function bindPlannerPlan(handoff: PlannerHandoff, worktreeId: string): Promise<void> {
  await run(['plan', 'bind', handoff.planId, '--workspace', worktreeId, '--yes'])
  await refreshPlanBindings()
}

/** A worktree-created callback that binds the plan; a failed bind is a toast, not a failed create. */
function bindPlannerPlanOnCreate(
  handoff: PlannerHandoff
): (creationId: string, worktreeId: string) => void {
  return (_creationId, worktreeId) => {
    bindPlannerPlan(handoff, worktreeId).catch((error: unknown) =>
      toast.error(
        translate(
          'components.newWorkspace.plannerHandoff.bindFailed',
          'Could not bind plan {{value0}} to the workspace: {{value1}}',
          { value0: handoff.planId, value1: toCliError(error).message }
        )
      )
    )
  }
}

/**
 * For a create with "Plan with Planner": creates the plan now and returns the callback that binds
 * it once the workspace exists, so a refused ID stops the create with its error. Without a
 * handoff, returns undefined.
 */
export async function withPlannerPlan(
  handoff: PlannerHandoff | null | undefined
): Promise<((creationId: string, worktreeId: string) => void) | undefined> {
  if (!handoff) {
    return undefined
  }
  await preparePlannerPlan(handoff)
  return bindPlannerPlanOnCreate(handoff)
}
