import { useCallback, useEffect, useState } from 'react'
import type { PlannerInfo } from '../../../../shared/planner/planner-channels'
import type { CliError } from '../../../../shared/planner/planner-types'

export type PlannerInfoQuery = {
  info: PlannerInfo | undefined
  loading: boolean
  error: CliError | undefined
  refetch: () => void
}

/** The CLI version, store path and availability; reads again on `refetch` (after the settings change). */
export function usePlannerInfo(): PlannerInfoQuery {
  const [info, setInfo] = useState<PlannerInfo | undefined>(undefined)
  const [error, setError] = useState<CliError | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    // A stale read must not land after a newer one started.
    let live = true
    setLoading(true)
    window.api.planner
      .info()
      .then((next) => {
        if (live) {
          setInfo(next)
          setError(undefined)
        }
      })
      .catch((failure: unknown) => {
        if (live) {
          setError({ code: 'bridge_error', message: String(failure) })
        }
      })
      .finally(() => {
        if (live) {
          setLoading(false)
        }
      })
    return () => {
      live = false
    }
  }, [nonce])

  const refetch = useCallback(() => setNonce((n) => n + 1), [])
  return { info, loading, error, refetch }
}
