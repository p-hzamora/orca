import type { PlannerSettings } from '../../../../../shared/planner/planner-channels'

type Cached = Pick<PlannerSettings, 'devMode' | 'executeModels'>

let cache: Cached = { devMode: false, executeModels: null }
const hydrated = new Set<(value: Cached) => void>()

export const readCache = (): Cached => cache

export function onHydrated(listener: (value: Cached) => void): void {
  hydrated.add(listener)
}

/** Loads the persisted settings into the synchronous cache; call when the planner loads. */
export async function hydrateSettingsCache(): Promise<void> {
  try {
    const { devMode, executeModels } = await window.api.planner.settings.get()
    cache = { devMode, executeModels }
    hydrated.forEach((listener) => listener(cache))
  } catch {
    // The defaults stay until the next planner load.
  }
}

/** Updates the cache at once and persists in the background; a failed write only loses the choice on restart. */
export function writeCache(patch: Partial<Cached>): void {
  cache = { ...cache, ...patch }
  window.api.planner.settings.set(patch).catch(() => undefined)
}
