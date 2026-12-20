import { useEffect, useState } from 'react'
import type { Catalog } from '../../../../../../shared/planner/planner-types'

export type CatalogStatus = 'loading' | 'ready' | 'unavailable'
type Loaded = { catalog: Catalog; status: 'ready' | 'unavailable' }

const unavailable = (): Loaded => ({ catalog: { skills: [], agents: [] }, status: 'unavailable' })
// Shared by every editor for a short while, so a project folder set later is picked up.
const CATALOG_TTL_MS = 30_000
let pending: Promise<Loaded> | null = null
let pendingProject: string | undefined
let fetchedAt = 0

/** One request shared by every editor; a failure resolves unavailable and is retried next time. */
export function fetchCatalog(project?: string): Promise<Loaded> {
  if (pending && (pendingProject !== project || Date.now() - fetchedAt > CATALOG_TTL_MS)) {
    pending = null
  }
  if (!pending) {
    fetchedAt = Date.now()
    pendingProject = project
  }
  pending ??= window.api.planner
    .catalog(project)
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
export function useCatalog(project?: string): { catalog: Catalog; status: CatalogStatus } {
  const [state, setState] = useState<{ catalog: Catalog; status: CatalogStatus }>({
    catalog: { skills: [], agents: [] },
    status: 'loading'
  })
  useEffect(() => {
    let live = true
    void fetchCatalog(project).then((loaded) => {
      if (live) {
        setState(loaded)
      }
    })
    return () => {
      live = false
    }
  }, [project])
  return state
}
