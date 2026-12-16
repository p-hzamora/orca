import { useEffect, useRef, useState } from 'react'

type Stacks<S> = { past: S[]; future: S[] }

export type History = {
  /** Pushes the current state; quick successive calls fold into one step unless `coalesce` is false. */
  remember: (coalesce?: boolean) => void
  /** Marks "just remembered", so the next coalescing call folds into it. */
  touch: () => void
  forget: () => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

/** Undo and redo over snapshots of `current`; `restore` applies one back to the editor. */
export function useHistory<S>(current: S | null, restore: (snap: S, from: S) => void): History {
  const [stacks, setStacks] = useState<Stacks<S>>({ past: [], future: [] })
  const latest = useRef({ current, stacks })
  const lastPush = useRef(0)
  useEffect(() => {
    latest.current = { current, stacks }
  })

  const remember = (coalesce = true): void => {
    const at = Date.now()
    const snap = latest.current.current
    if (!snap || (coalesce && at - lastPush.current < 600)) {
      return
    }
    lastPush.current = at
    setStacks((s) => ({ past: [...s.past.slice(-99), snap], future: [] }))
  }
  const touch = (): void => {
    lastPush.current = Date.now()
  }
  const forget = (): void => setStacks({ past: [], future: [] })
  const step = (back: boolean): void => {
    const { current: now, stacks: s } = latest.current
    const snap = (back ? s.past : s.future).at(-1)
    if (!snap || !now) {
      return
    }
    setStacks(
      back
        ? { past: s.past.slice(0, -1), future: [...s.future, now] }
        : { past: [...s.past, now], future: s.future.slice(0, -1) }
    )
    restore(snap, now)
    lastPush.current = 0
  }

  return {
    remember,
    touch,
    forget,
    undo: () => step(true),
    redo: () => step(false),
    canUndo: stacks.past.length > 0,
    canRedo: stacks.future.length > 0
  }
}
