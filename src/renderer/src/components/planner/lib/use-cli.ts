import { useCallback, useEffect, useRef, useState } from 'react'
import type { CliError } from '../../../../../shared/planner/planner-types'
import { run, toCliError } from './planner-client'

export type Query<T> = {
  data: T | undefined
  error: CliError | undefined
  loading: boolean
  /** Reads again; resolves when the new read has landed or been superseded. */
  refetch: () => Promise<void>
}

type Loaded<T> = { key: string | null; data?: T; error?: CliError }

/**
 * Read with the CLI and keep it fresh. `args` null skips the call. With `pollMs` the read repeats,
 * so work done by agents in other terminals shows up without a refresh.
 */
export function useCli<T>(args: string[] | null, pollMs?: number): Query<T> {
  const key = args ? JSON.stringify(args) : null
  const [state, setState] = useState<Loaded<T>>({ key: null })
  const [loading, setLoading] = useState(false)
  // Reads can overlap (a slow CLI, a poll and a refetch): only the newest one may land.
  const issued = useRef(0)
  const keyRef = useRef(key)

  useEffect(() => {
    keyRef.current = key
  }, [key])

  const load = useCallback(
    async (quiet: boolean): Promise<void> => {
      if (!key) {
        return
      }
      const ticket = ++issued.current
      const latest = (): boolean => keyRef.current === key && issued.current === ticket
      setLoading(true)
      try {
        const data = await run<T>(JSON.parse(key) as string[], { quiet })
        if (latest()) {
          setState({ key, data })
        }
      } catch (error) {
        if (latest()) {
          const failure = toCliError(error)
          setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: failure }))
        }
      } finally {
        if (issued.current === ticket) {
          setLoading(false)
        }
      }
    },
    [key]
  )

  useEffect(() => {
    void load(false)
    if (!pollMs) {
      return
    }
    const poll = (): void => {
      if (document.visibilityState === 'visible') {
        void load(true)
      }
    }
    const timer = setInterval(poll, pollMs)
    // Polls pause while the window is hidden: read again as soon as it is back.
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [load, pollMs])

  const same = state.key === key
  return {
    data: same ? state.data : undefined,
    error: same ? state.error : undefined,
    loading,
    refetch: () => load(true)
  }
}
