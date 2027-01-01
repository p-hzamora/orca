/** Narrowing helpers for untrusted values that cross the IPC and CLI boundaries. */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isErrnoCode(error: unknown, code: string): boolean {
  return isRecord(error) && error.code === code
}

export function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string')
}

export function parseExecuteModels(value: unknown): { coordinator: string; worker: string } | null {
  return isRecord(value) &&
    typeof value.coordinator === 'string' &&
    typeof value.worker === 'string'
    ? { coordinator: value.coordinator, worker: value.worker }
    : null
}
