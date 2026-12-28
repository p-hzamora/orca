/** A plan's default agents: the `plan create` and `plan edit` options that store them. Pure, no I/O. */
import type { Worker } from '#shared/planner/planner-types'

export type PlanAgents = { coordinator: Worker | null; worker: Worker | null }

function changedFlags(role: string, before: Worker | null, after: Worker | null): string[] {
  const model = after?.model ?? ''
  const effort = after?.effort ?? ''
  if (model !== (before?.model ?? '')) {
    // A new model drops the stored effort, so the effort always goes with it.
    return [`--${role}-model`, model, ...(model && effort ? [`--${role}-effort`, effort] : [])]
  }
  return effort === (before?.effort ?? '') ? [] : [`--${role}-effort`, effort]
}

/** Only what changed is sent; "" clears a default. */
export function planAgentFlags(before: PlanAgents, after: PlanAgents): string[] {
  return [
    ...changedFlags('coordinator', before.coordinator, after.coordinator),
    ...changedFlags('worker', before.worker, after.worker)
  ]
}
