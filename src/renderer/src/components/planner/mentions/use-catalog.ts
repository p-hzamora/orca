import { useEffect, useState } from 'react'
import type { Catalog } from '../../../../../shared/planner/planner-types'

export type CatalogStatus = 'loading' | 'ready' | 'unavailable'
type Loaded = { catalog: Catalog; status: 'ready' | 'unavailable' }

const unavailable = (): Loaded => ({ catalog: { skills: [], agents: [] }, status: 'unavailable' })
let pending: Promise<Loaded> | null = null

/** One request shared by every editor; a failure resolves unavailable and is retried next time. */
export function fetchCatalog(): Promise<Loaded> {
  pending ??= window.api.planner
    .catalog()
    .then((c): Loaded => ({
      catalog: {
        skills: Array.isArray(c?.skills) ? c.skills : [],
        agents: Array.isArray(c?.agents) ? c.agents : []
      },
      status: 'ready'
    }))
    .catch(() => {
      pending = null
      return unavailable()
    })
  return pending
}

export function resetCatalogCache(): void {
  pending = null
}

/** The installed skills and agents; `loading` until the request settles. */
export function useCatalog(): { catalog: Catalog; status: CatalogStatus } {
  const [state, setState] = useState<{ catalog: Catalog; status: CatalogStatus }>({
    catalog: { skills: [], agents: [] },
    status: 'loading'
  })
  useEffect(() => {
    let live = true
    void fetchCatalog().then((loaded) => {
      if (live) {
        setState(loaded)
      }
    })
    return () => {
      live = false
    }
  }, [])
  return state
}
