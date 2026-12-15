import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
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

type ReadResult<T> = { data: T; error?: undefined } | { data?: undefined; error: CliError }

async function read<T>(args: string[], quiet: boolean): Promise<ReadResult<T>> {
  try {
    return { data: await run<T>(args, { quiet }) }
  } catch (error) {
    return { error: toCliError(error) }
  }
}

/**
 * Read with the CLI and keep it fresh. `args` null skips the call. With `pollMs` the read repeats,
 * so work done by agents in other terminals shows up without a refresh.
 */
export function useCli<T>(args: string[] | null, pollMs?: number): Query<T> {
  const key = args ? JSON.stringify(args) : null
  const argv = useMemo<string[] | null>(() => (key ? JSON.parse(key) : null), [key])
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
      if (!key || !argv) {
        return
      }
      const ticket = ++issued.current
      setLoading(true)
      const result = await read<T>(argv, quiet)
      if (issued.current !== ticket) {
        return
      }
      setLoading(false)
      if (keyRef.current !== key) {
        return
      }
      if (result.error) {
        const failure = result.error
        setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: failure }))
      } else {
        setState({ key, data: result.data })
      }
    },
    [key, argv]
  )

  useEffect(() => {
    void load(false)
    if (!pollMs) {
      return
    }
    return installWindowVisibilityInterval({ run: () => void load(true), intervalMs: pollMs })
  }, [load, pollMs])

  const same = state.key === key
  return {
    data: same ? state.data : undefined,
    error: same ? state.error : undefined,
    loading,
    refetch: () => load(true)
  }
}
