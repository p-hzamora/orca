import type { OrcaModels } from '#shared/planner/planner-channels'

/** The agent id (the value of `--agent`) that runs `modelId`, or undefined for an unknown model. */
export function agentOfModel(models: OrcaModels | undefined, modelId: string): string | undefined {
  return models?.agents.find((a) => a.models.some((m) => m.id === modelId))?.id
}

/** Like `agentOfModel`, but knows by its prefix a model the catalog does not list, as the engine does. */
export function agentOfPlanModel(
  models: OrcaModels | undefined,
  modelId: string
): string | undefined {
  const byPrefix = modelId.startsWith('claude-')
    ? 'claude'
    : /^(gpt|codex)-/.test(modelId)
      ? 'codex'
      : undefined
  return agentOfModel(models, modelId) ?? byPrefix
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
