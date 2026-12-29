import { translate } from '@/i18n/i18n'
import { refreshPlanBindings } from './plan-bindings'
import { run, toCliError } from './planner-client'
import { toastError, toastOk } from './toasts'

async function change(args: string[], done: string): Promise<boolean> {
  try {
    await run(['plan', ...args, '--yes'])
    toastOk(done)
    return true
  } catch (error) {
    toastError(toCliError(error))
    return false
  } finally {
    await refreshPlanBindings()
  }
}

/** Binds the plan to the workspace; both leave the pair they had. Refused while a step is claimed. */
export function attachPlan(
  planId: string,
  workspace: { id: string; name: string }
): Promise<boolean> {
  return change(
    ['bind', planId, '--workspace', workspace.id, '--replace'],
    translate('planner.attach.done', 'Plan {{plan}} attached to {{workspace}}', {
      plan: planId,
      workspace: workspace.name
    })
  )
}

/** Forgets the plan's workspace; the workspace and the plan stay. */
export function detachPlan(planId: string): Promise<boolean> {
  return change(
    ['unbind', planId],
    translate('planner.attach.removed', 'Plan {{plan}} has no workspace now', { plan: planId })
  )
}
