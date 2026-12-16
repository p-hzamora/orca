import { useSyncExternalStore } from 'react'
import type { ProgramBinding } from '../../../../../shared/planner/planner-channels'

let bindings: readonly ProgramBinding[] = []
let loaded = false
const listeners = new Set<() => void>()

/** The bound programs as last read; refresh first when it must be current. */
export function readProgramBindings(): readonly ProgramBinding[] {
  return bindings
}

/** Re-reads the bound programs from the plan store; call after a bind. */
export async function refreshProgramBindings(): Promise<void> {
  loaded = true
  try {
    bindings = (await window.api?.planner?.programBindings()) ?? []
  } catch {
    bindings = []
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!loaded) {
    void refreshProgramBindings()
  }
  return () => listeners.delete(listener)
}

/** The program a workspace coordinates, or null; every card shares one read of the store. */
export function useBoundProgram(worktreeId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => bindings.find((binding) => binding.worktree === worktreeId)?.program ?? null
  )
}
