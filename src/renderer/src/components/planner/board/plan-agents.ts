/** A plan's default agents: the `plan create` and `plan edit` options that store them. Pure, no I/O. */
import type { ExecuteModels } from '#shared/planner/planner-ports'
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

/** What Execute opens with: the plan's default agents, else the last models chosen. */
export function executeModelsOf(plan: PlanAgents, remembered: ExecuteModels): ExecuteModels {
  const { coordinator, worker } = plan
  return {
    coordinator: coordinator?.model ?? remembered.coordinator,
    worker: worker?.model ?? remembered.worker,
    ...(coordinator?.effort ? { coordinatorEffort: coordinator.effort } : {}),
    ...(worker?.effort ? { effort: worker.effort } : {})
  }
}

export function agentsOf(models: ExecuteModels): PlanAgents {
  return {
    coordinator: { model: models.coordinator, effort: models.coordinatorEffort ?? null },
    worker: { model: models.worker, effort: models.effort ?? null }
  }
}

/** Only what changed is sent; "" clears a default. */
export function planAgentFlags(before: PlanAgents, after: PlanAgents): string[] {
  return [
    ...changedFlags('coordinator', before.coordinator, after.coordinator),
    ...changedFlags('worker', before.worker, after.worker)
  ]
}
