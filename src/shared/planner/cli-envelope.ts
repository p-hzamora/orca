/** Parses the single JSON envelope `orca-planner --json` prints; the result is returned unchanged. */
import type { CliError } from './planner-types'

export type CliEnvelope = { ok: true; result: unknown } | { ok: false; error: CliError }

export function parseCliEnvelope(stdout: string, stderr: string): CliEnvelope {
  try {
    const parsed = JSON.parse(stdout) as { ok?: unknown; result?: unknown; error?: CliError }
    if (parsed.ok === true) {
      return { ok: true, result: parsed.result }
    }
    if (parsed.ok === false && typeof parsed.error?.message === 'string') {
      return { ok: false, error: parsed.error }
    }
  } catch {
    // Not JSON: the CLI printed a plain failure.
  }
  return {
    ok: false,
    error: { code: 'bridge_error', message: (stderr || stdout).trim() || 'No output.' }
  }
}
