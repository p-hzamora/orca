import type { OrcaModelEntry, OrcaModels } from '../../../../../shared/planner/planner-channels'

/** The models Orca lists for the agent `worker`; empty for an unknown agent or before the list loads. */
export function agentModels(models: OrcaModels | undefined, worker: string): OrcaModelEntry[] {
  return models?.agents.find((a) => a.id === worker)?.models ?? []
}

/** The agent id (the value of `--agent`) that runs `modelId`, or undefined for an unknown model. */
export function agentOfModel(models: OrcaModels | undefined, modelId: string): string | undefined {
  return models?.agents.find((a) => a.models.some((m) => m.id === modelId))?.id
}
