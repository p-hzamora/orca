import { useEffect, useSyncExternalStore } from 'react'

// Every planner editor with unsaved edits holds one entry while it is mounted.
const dirtySources = new Set<object>()
const listeners = new Set<() => void>()
let answer: ((discard: boolean) => void) | null = null

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function hasUnsavedPlannerChanges(): boolean {
  return dirtySources.size > 0
}

/** Marks this editor's edits as unsaved while `dirty` holds, so every way out of them asks first. */
export function useUnsavedPlannerChanges(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) {
      return
    }
    const source = {}
    dirtySources.add(source)
    return () => {
      dirtySources.delete(source)
    }
  }, [dirty])
}

/** Resolves true when nothing is unsaved or the user chose Discard; a second request while asking is refused. */
export function confirmDiscardPlannerChanges(): Promise<boolean> {
  if (!hasUnsavedPlannerChanges()) {
    return Promise.resolve(true)
  }
  if (answer) {
    return Promise.resolve(false)
  }
  return new Promise((resolve) => {
    answer = resolve
    emit()
  })
}

/** Runs `go` once unsaved planner edits are discarded, or at once when there are none. */
export function guardPlannerLeave(go: () => void): void {
  void confirmDiscardPlannerChanges().then((discard) => {
    if (discard) {
      go()
    }
  })
}

/** The dialog's reply; the editors drop their marks themselves as the leave unmounts them. */
export function answerDiscardPrompt(discard: boolean): void {
  const reply = answer
  answer = null
  emit()
  reply?.(discard)
}

export function useDiscardPromptOpen(): boolean {
  return useSyncExternalStore(subscribe, () => answer !== null)
}
