/** Module store of recent orca-planner calls for the developer log. Not app state: dev-only, high-churn, never persisted. */
import type { CallRecord } from '../../../../../shared/planner/planner-types'

const MAX_CALLS = 200

let calls: readonly CallRecord[] = []
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function getCallLog(): readonly CallRecord[] {
  return calls
}

export function subscribeCallLog(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Newest first, capped. */
export function pushCall(call: CallRecord): void {
  calls = [call, ...calls].slice(0, MAX_CALLS)
  emit()
}

export function clearCallLog(): void {
  calls = []
  emit()
}
