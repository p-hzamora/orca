/** Runs the external `orca-planner` CLI with an argument array (never a shell) and returns its JSON envelope. */
import { runProcess } from '@orca/process-host'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { checkCliRequest } from '../../../shared/planner/cli-allow-list'
import { parseCliEnvelope, type CliEnvelope } from '../../../shared/planner/cli-envelope'
import type {
  PlannerInfo,
  PlannerRunReply,
  PlannerRunRequest,
  PlannerSettings
} from '../../../shared/planner/planner-channels'
import type { CliError } from '../../../shared/planner/planner-types'

const FILE_TOKEN = /^@file:(.+)$/
const DEFAULT_TIMEOUT_MS = 60_000
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024

type SpawnResult = { stdout: string; stderr: string; failure: string | null }

function bridgeError(message: string): CliError {
  return { code: 'bridge_error', message }
}

async function exec(
  cliPath: string,
  argv: string[],
  cwd: string | undefined,
  signal: AbortSignal | undefined
): Promise<SpawnResult> {
  try {
    const result = await runProcess({
      program: cliPath,
      args: argv,
      cwd,
      timeoutMs: DEFAULT_TIMEOUT_MS,
      maxOutputBytes: MAX_OUTPUT_BYTES,
      signal
    })
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      failure: result.timedOut ? 'The CLI timed out.' : null
    }
  } catch (error) {
    return {
      stdout: '',
      stderr: '',
      failure: error instanceof Error ? error.message : String(error)
    }
  }
}

/** Whether `error` means the executable itself is missing, as opposed to the CLI failing. */
function isMissing(failure: string | null): boolean {
  return failure !== null && /ENOENT/.test(failure)
}

export async function runPlannerCli(
  req: PlannerRunRequest,
  settings: PlannerSettings,
  signal?: AbortSignal
): Promise<PlannerRunReply> {
  const started = Date.now()
  const ms = (): number => Date.now() - started
  const checked = checkCliRequest(req)
  if (!checked.ok) {
    return { ok: false, error: checked.error, ms: ms() }
  }
  const hasFiles = Object.keys(checked.files).length > 0
  const dir = hasFiles ? await mkdtemp(path.join(tmpdir(), 'orca-planner-ui-')) : null
  try {
    if (dir) {
      for (const [name, entry] of Object.entries(checked.files)) {
        const file = path.join(dir, name)
        await writeFile(
          file,
          typeof entry === 'string' ? entry : Buffer.from(entry.base64, 'base64')
        )
      }
    }
    const args = checked.argv.map((arg) => {
      const match = FILE_TOKEN.exec(arg)
      return match && dir ? path.join(dir, match[1]) : arg
    })
    const { stdout, stderr, failure } = await exec(
      settings.cliPath,
      [...args, '--json'],
      settings.projectFolder ?? undefined,
      signal
    )
    if (failure && stdout === '') {
      const message = isMissing(failure)
        ? `Cannot find ${settings.cliPath}. Install orca-planner or set its path.`
        : `Cannot run ${settings.cliPath}: ${failure}`
      return { ok: false, error: bridgeError(message), ms: ms() }
    }
    const envelope = parseCliEnvelope(stdout, stderr)
    return envelope.ok
      ? { ok: true, value: envelope.result, ms: ms() }
      : { ok: false, error: envelope.error, ms: ms() }
  } finally {
    if (dir) {
      await rm(dir, { recursive: true, force: true })
    }
  }
}

/** The CLI version and project store, or why neither can be read. */
export async function readPlannerInfo(settings: PlannerSettings): Promise<PlannerInfo> {
  const base = { cliPath: settings.cliPath, projectFolder: settings.projectFolder }
  const { stdout, failure } = await exec(
    settings.cliPath,
    ['--version'],
    settings.projectFolder ?? undefined,
    undefined
  )
  const version = /\d+\.\d+\.\d+\S*/.exec(stdout)?.[0] ?? null
  if (failure || version === null) {
    return {
      ...base,
      available: false,
      version: null,
      storePath: null,
      reason: isMissing(failure) ? 'missing' : 'failed'
    }
  }
  return {
    ...base,
    available: true,
    version,
    storePath: settings.projectFolder ? path.join(settings.projectFolder, '.orca-planner') : null
  }
}

/** Parses the CLI's stdout into its envelope; anything that is not an envelope is a `bad_output` error. */
export function parsePlannerStdout(stdout: string, stderr = ''): CliEnvelope {
  return parseCliEnvelope(stdout, stderr)
}
