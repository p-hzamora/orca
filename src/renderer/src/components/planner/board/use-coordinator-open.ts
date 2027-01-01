import { useEffect, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { OrcaStopAdapter } from '../lib/orca'

const POLL_MS = 3000

/** Whether a coordinator terminal of the plan is open; it can end or start outside this page. */
export function useCoordinatorOpen(planId: string): boolean {
  const [openFor, setOpenFor] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    const read = async (): Promise<void> => {
      const open = await OrcaStopAdapter.coordinatorOpen(planId).catch(() => false)
      if (live) {
        setOpenFor(open ? planId : null)
      }
    }
    void read()
    const stop = installWindowVisibilityInterval({ run: () => void read(), intervalMs: POLL_MS })
    return () => {
      live = false
      stop()
    }
  }, [planId])
  return openFor === planId
}
