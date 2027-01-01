import { useSyncExternalStore } from 'react'
import type { PlanBinding } from '#shared/planner/planner-channels'

let bindings: readonly PlanBinding[] = []
let loaded = false
const listeners = new Set<() => void>()

/** The bound plans as last read; refresh first when it must be current. */
export function readPlanBindings(): readonly PlanBinding[] {
  return bindings
}

/** Re-reads the bound plans from the plan store; call after a bind. */
export async function refreshPlanBindings(): Promise<void> {
  loaded = true
  try {
    bindings = (await window.api?.planner?.planBindings()) ?? []
  } catch {
    bindings = []
  }
  listeners.forEach((listener) => listener())
}

/** The workspace the plan is bound to right now; a failed read throws instead of reading as none. */
export async function readBoundWorkspace(planId: string): Promise<string | null> {
  const current = await window.api.planner.planBindings()
  return current.find((binding) => binding.plan === planId)?.worktree ?? null
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (!loaded) {
    void refreshPlanBindings()
  }
  return () => listeners.delete(listener)
}

/** Every bound plan; the array keeps its identity until the next refresh. */
export function usePlanBindings(): readonly PlanBinding[] {
  return useSyncExternalStore(subscribe, readPlanBindings)
}

/** The plan a workspace coordinates, or null; every card shares one read of the store. */
export function useBoundPlan(worktreeId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => bindings.find((binding) => binding.worktree === worktreeId)?.plan ?? null
  )
}
