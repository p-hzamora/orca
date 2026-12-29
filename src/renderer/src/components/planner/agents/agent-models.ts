import type { OrcaModels } from '#shared/planner/planner-channels'

/** Swaps a model the catalog does not list for the catalog's first model; an empty catalog keeps the choice. */
export function withCatalogModels<T extends { coordinator: string; worker: string }>(
  chosen: T,
  catalog: OrcaModels
): T {
  const first = catalog.agents.flatMap((a) => a.models)[0]?.id
  if (first === undefined) {
    return chosen
  }
  const listed = (id: string): boolean =>
    catalog.agents.some((a) => a.models.some((m) => m.id === id))
  return {
    ...chosen,
    coordinator: listed(chosen.coordinator) ? chosen.coordinator : first,
    worker: listed(chosen.worker) ? chosen.worker : first
  }
}
