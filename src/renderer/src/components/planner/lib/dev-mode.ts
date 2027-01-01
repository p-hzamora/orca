import { create } from 'zustand'
import { onHydrated, readCache, writeCache } from './settings-cache'

/** Developer mode shows the CLI log: every call, its arguments and result. Persisted in Orca's planner settings. */
export const useDevMode = create<{ on: boolean; toggle: () => void }>((set) => ({
  on: readCache().devMode,
  toggle: () =>
    set((s) => {
      writeCache({ devMode: !s.on })
      return { on: !s.on }
    })
}))

onHydrated((value) => useDevMode.setState({ on: value.devMode }))
