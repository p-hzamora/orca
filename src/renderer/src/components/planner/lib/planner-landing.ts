import { appStoreActions } from '@/store/actions'

let pending: string | null = null
const listeners = new Set<(tab: string) => void>()

/** Opens the Planner on one tab; an already open page switches to it. */
export function openPlannerAt(tab: string): void {
  pending = tab
  listeners.forEach((listener) => listener(tab))
  appStoreActions.openPlannerPage()
}

/** The tab a caller asked to land on, once; null when the Planner was opened plainly. */
export function takePlannerLanding(): string | null {
  const tab = pending
  pending = null
  return tab
}

export function onPlannerLanding(listener: (tab: string) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
