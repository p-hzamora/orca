import type { Point } from '../model/model'
import type { Route, Routes, Side } from '../model/route'

export type SavedLayout = { positions: Record<string, Point>; routes: Routes; fold: number | null }
export type LayoutPort = {
  read: (id: string) => Promise<unknown>
  write: (id: string, layout: SavedLayout) => Promise<void>
}
export type LayoutStore = {
  load: (workflowId: string) => Promise<SavedLayout | null>
  save: (workflowId: string, layout: SavedLayout) => void
  flush: () => Promise<void>
}
export type LayoutStoreOptions = { debounceMs?: number; onWriteError?: (error: unknown) => void }

const SIDES: readonly Side[] = ['top', 'bottom', 'left', 'right']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cleanPoint(value: unknown): Point | null {
  if (!isRecord(value)) {
    return null
  }
  const { x, y } = value
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)
    ? { x, y }
    : null
}

function cleanRoute(value: unknown): Route | null {
  if (!isRecord(value)) {
    return null
  }
  const route: Route = {}
  for (const key of ['source', 'target'] as const) {
    const side = value[key]
    const match = SIDES.find((s) => s === side)
    if (match) {
      route[key] = match
    }
  }
  if (Array.isArray(value.points)) {
    const points = value.points.map(cleanPoint)
    if (points.every((p): p is Point => p !== null)) {
      route.points = points
    }
  }
  return route
}

/** Drops non-finite numbers, malformed routes and, with `knownIds`, positions of nodes that are gone. */
export function cleanLayout(raw: unknown, knownIds?: ReadonlySet<string>): SavedLayout {
  const source = isRecord(raw) ? raw : {}
  const positions: Record<string, Point> = {}
  if (isRecord(source.positions)) {
    for (const [id, value] of Object.entries(source.positions)) {
      const point = cleanPoint(value)
      if (point && (!knownIds || knownIds.has(id))) {
        positions[id] = point
      }
    }
  }
  const routes: Routes = {}
  if (isRecord(source.routes)) {
    for (const [id, value] of Object.entries(source.routes)) {
      const route = cleanRoute(value)
      if (route) {
        routes[id] = route
      }
    }
  }
  const fold =
    typeof source.fold === 'number' && Number.isFinite(source.fold) && source.fold > 0
      ? source.fold
      : null
  return { positions, routes, fold }
}

export function createLayoutStore(port: LayoutPort, options: LayoutStoreOptions = {}): LayoutStore {
  const { debounceMs = 300, onWriteError } = options
  const cache = new Map<string, SavedLayout>()
  const dirty = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | null = null

  async function flush(): Promise<void> {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    const ids = [...dirty]
    dirty.clear()
    await Promise.all(
      ids.map(async (id) => {
        const layout = cache.get(id)
        if (!layout) {
          return
        }
        try {
          await port.write(id, layout)
        } catch (error) {
          dirty.add(id)
          onWriteError?.(error)
        }
      })
    )
  }

  return {
    async load(workflowId) {
      const known = cache.get(workflowId)
      if (known) {
        return known
      }
      let raw: unknown
      try {
        raw = await port.read(workflowId)
      } catch {
        return null
      }
      // A change made while the read was pending wins over what was on disk.
      const changed = cache.get(workflowId)
      if (changed) {
        return changed
      }
      if (raw === null || raw === undefined) {
        return null
      }
      const layout = cleanLayout(raw)
      cache.set(workflowId, layout)
      return layout
    },
    save(workflowId, layout) {
      cache.set(workflowId, structuredClone(layout))
      dirty.add(workflowId)
      if (timer !== null) {
        clearTimeout(timer)
      }
      timer = setTimeout(() => void flush(), debounceMs)
    },
    flush
  }
}
