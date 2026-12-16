import type { EditPorts } from '../../../../../shared/planner/planner-ports'
import { createArgs, deleteArgs, editEligibility, isSameSpec } from './edit'
import type { PlanSpec } from './edit'

export type EditResult =
  | { status: 'saved' }
  | { status: 'unchanged' }
  | { status: 'failed'; message: string; rolledBack: boolean }

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Compensating saga: delete the plan, create the edited one, recreate the original if that fails. */
export async function editPlan(
  original: PlanSpec,
  edited: PlanSpec,
  ports: EditPorts
): Promise<EditResult> {
  if (isSameSpec(original, edited)) {
    return { status: 'unchanged' }
  }
  try {
    const eligibility = editEligibility(await ports.loadEvents(original.id), {
      workflow: original.workflow
    })
    if (!eligibility.allowed) {
      return { status: 'failed', message: eligibility.reasonDefault, rolledBack: true }
    }
  } catch (error) {
    return { status: 'failed', message: messageOf(error), rolledBack: true }
  }
  try {
    await ports.run(deleteArgs(original.id))
  } catch (error) {
    return { status: 'failed', message: messageOf(error), rolledBack: true }
  }
  try {
    await ports.run(createArgs(edited), { files: { 'request.md': edited.request } })
    return { status: 'saved' }
  } catch (error) {
    const message = messageOf(error)
    try {
      await ports.run(createArgs(original), { files: { 'request.md': original.request } })
      return { status: 'failed', message, rolledBack: true }
    } catch {
      return { status: 'failed', message, rolledBack: false }
    }
  }
}
