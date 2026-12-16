import type { OrcaModelEntry, OrcaModels } from '../../../../../shared/planner/planner-channels'

/** The models Orca lists for the agent `worker`; empty for an unknown agent or before the list loads. */
export function agentModels(models: OrcaModels | undefined, worker: string): OrcaModelEntry[] {
  return models?.agents.find((a) => a.id === worker)?.models ?? []
}

/** The agent id (the value of `--agent`) that runs `modelId`, or undefined for an unknown model. */
export function agentOfModel(models: OrcaModels | undefined, modelId: string): string | undefined {
  return models?.agents.find((a) => a.models.some((m) => m.id === modelId))?.id
}

/** Swaps a model the catalog does not list for the catalog's first model; an empty catalog keeps the choice. */
export function withCatalogModels<T extends { coordinator: string; worker: string }>(
  chosen: T,
  catalog: OrcaModels
): T {
  const first = catalog.agents.flatMap((a) => a.models)[0]?.id
  if (first === undefined) {
    return chosen
  }
  const listed = (id: string): boolean => agentOfModel(catalog, id) !== undefined
  return {
    ...chosen,
    coordinator: listed(chosen.coordinator) ? chosen.coordinator : first,
    worker: listed(chosen.worker) ? chosen.worker : first
  }
}
