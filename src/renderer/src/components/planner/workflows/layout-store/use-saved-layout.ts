import { useEffect, useEffectEvent, useState } from 'react'
import type { Point } from '../model/model'
import type { Routes } from '../model/route'
import type { LayoutStore, SavedLayout } from './layout-store'

export type CurrentLayout = {
  positions: Record<string, Point>
  routes: Routes
  fold: number | null
}
type Loaded = { workflowId: string | null; initial: SavedLayout | null }

/** Loads a workflow's saved layout once, then writes `current` back (debounced by the store). */
export function useSavedLayout(args: {
  workflowId: string | null
  store: LayoutStore
  current: CurrentLayout
  /** Called once per workflow with what was saved (null: nothing), in the same batch that marks it ready. */
  onLoaded?: (saved: SavedLayout | null) => void
}): { status: 'loading' | 'ready'; initial: SavedLayout | null } {
  const { workflowId, store, current, onLoaded } = args
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const ready = loaded !== null && loaded.workflowId === workflowId
  const loadedEvent = useEffectEvent((saved: SavedLayout | null) => onLoaded?.(saved))

  useEffect(() => {
    if (workflowId === null) {
      return
    }
    let stale = false
    void store.load(workflowId).then((initial) => {
      if (!stale) {
        loadedEvent(initial)
        setLoaded({ workflowId, initial })
      }
    })
    const hide = (): void => {
      if (document.visibilityState === 'hidden') {
        void store.flush()
      }
    }
    const leave = (): void => void store.flush()
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', leave)
    return () => {
      stale = true
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', leave)
      void store.flush()
    }
  }, [workflowId, store])

  useEffect(() => {
    if (workflowId !== null && ready) {
      store.save(workflowId, {
        positions: current.positions,
        routes: current.routes,
        fold: current.fold
      })
    }
  }, [workflowId, ready, store, current.positions, current.routes, current.fold])

  return { status: ready ? 'ready' : 'loading', initial: ready ? loaded.initial : null }
}
