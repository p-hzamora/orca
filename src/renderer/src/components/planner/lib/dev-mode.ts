import { useCallback, useEffect, useState } from 'react'

/** Developer mode shows the CLI log: every call, its arguments and result. Persisted in Orca's planner settings. */
export function useDevMode(): { on: boolean; toggle: () => void } {
  const [on, setOn] = useState(false)
  useEffect(() => {
    let live = true
    window.api.planner.settings
      .get()
      .then((s) => {
        if (live) {
          setOn(s.devMode)
        }
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [])
  const toggle = useCallback(() => {
    const next = !on
    setOn(next)
    window.api.planner.settings.set({ devMode: next }).catch(() => undefined)
  }, [on])
  return { on, toggle }
}
