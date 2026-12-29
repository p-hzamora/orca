/** Runs the external `orca-planner` CLI with an argument array (never a shell) and returns its JSON envelope. */
import { errorMessage } from '#shared/errors/error-message'
import { runProcess } from '@orca/process-host'
import { app } from 'electron'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  buildPlannerLaunch,
  findPlannerEngineDir,
  plannerUvProgram
} from '#shared/planner/planner-launch'
import { plannerHomeEnv, plannerStorePath } from '#shared/planner/planner-home'
import {
  isStoreRead,
  plannerStoreStamp,
  readThroughCache,
  STORE_OVERRIDES
} from './planner-read-cache'
import { checkCliRequest } from '#shared/planner/cli-allow-list'
import { parseCliEnvelope, type CliEnvelope } from '#shared/planner/cli-envelope'
import {
  DEFAULT_PLANNER_CLI_PATH,
  type PlannerInfo,
  type PlannerRunReply,
  type PlannerRunRequest,
  type PlannerSettings,
  type PlannerStoreOrigin
} from '#shared/planner/planner-channels'
import type { CliError, FileEntry } from '#shared/planner/planner-types'

const FILE_TOKEN = /^@file:(.+)$/
const DEFAULT_TIMEOUT_MS = 60_000
// The first call may download Python and the engine's dependencies.
const SETUP_TIMEOUT_MS = 10 * 60_000
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024

type CheckedRequest = { argv: string[]; files: Record<string, FileEntry>; project?: string }

type SpawnResult = { stdout: string; stderr: string; failure: string | null }

function bridgeError(message: string): CliError {
  return { code: 'bridge_error', message }
}

type Launch = { command: string; args: string[]; env: Record<string, string> }

const UV_GUIDANCE = [
  'The planner engine needs `uv`, which was not found. Packaged Orca ships it: reinstall Orca,',
  'or install uv yourself (https://docs.astral.sh/uv/) and try again.'
].join('\n')

function hasCliOverride(settings: PlannerSettings): boolean {
  const override = settings.cliPath.trim()
  return override !== '' && override !== DEFAULT_PLANNER_CLI_PATH
}

/** An explicit cliPath wins; otherwise the engine bundled with `orca planner`, then `orca-planner` on PATH. */
async function resolveLaunch(settings: PlannerSettings, argv: string[]): Promise<Launch> {
  if (hasCliOverride(settings)) {
    return { command: settings.cliPath.trim(), args: argv, env: {} }
  }
  const launch = await buildPlannerLaunch(argv, await findPlannerEngineDir(), app.isPackaged)
  return { command: launch.command, args: launch.args, env: launch.env }
}

async function missingMessage(launch: Launch, settings: PlannerSettings): Promise<string> {
  return launch.command === (await plannerUvProgram())
    ? UV_GUIDANCE
    : `Cannot find ${settings.cliPath}. Install orca-planner or set its path.`
}

async function exec(
  launch: Launch,
  cwd: string | undefined,
  signal: AbortSignal | undefined,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<SpawnResult> {
  try {
    const homeEnv = await plannerHomeEnv(app.getPath('userData'))
    const result = await runProcess({
      program: launch.command,
      args: launch.args,
      env: { ...process.env, ...homeEnv, ...launch.env },
      cwd,
      timeoutMs,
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
      failure: errorMessage(error)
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
  const checked = checkCliRequest(req)
  if (!checked.ok) {
    return { ok: false, error: checked.error, ms: Date.now() - started }
  }
  const read = (): Promise<PlannerRunReply> => runCheckedPlannerCli(checked, settings, signal)
  const cached = signal ? null : await storeReadKey(checked, settings)
  return cached ? readThroughCache(cached.key, cached.stamp, read) : read()
}

/** Where a read may be answered from memory, or null when it has to run. */
async function storeReadKey(
  checked: CheckedRequest,
  settings: PlannerSettings
): Promise<{ key: string; stamp: string } | null> {
  if (!isStoreRead(checked.argv) || hasCliOverride(settings)) {
    return null
  }
  const home = (await plannerHomeEnv(app.getPath('userData'))).ORCA_PLANNER_HOME
  const cwd = checked.project ?? settings.projectFolder ?? process.cwd()
  const stamp = home ? await plannerStoreStamp(home, cwd) : null
  return stamp === null ? null : { key: JSON.stringify([home, cwd, checked]), stamp }
}

/** Names the project, and the page's own plan store: a project's `[storage]` would hide the new task from the page. */
async function projectArgs(project: string): Promise<string[]> {
  const home = (await plannerHomeEnv(app.getPath('userData'))).ORCA_PLANNER_HOME
  const keepsOwnStore = STORE_OVERRIDES.some((name) => process.env[name])
  return [
    '--project',
    project,
    ...(home && !keepsOwnStore ? ['--backend', 'file', '--store', home] : [])
  ]
}

/** Runs argv the main process built itself (never renderer input), so the UI allow-list does not apply. */
export async function runCheckedPlannerCli(
  checked: CheckedRequest,
  settings: PlannerSettings,
  signal?: AbortSignal
): Promise<PlannerRunReply> {
  const started = Date.now()
  const ms = (): number => Date.now() - started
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
    const launch = await resolveLaunch(settings, [
      ...(checked.project ? await projectArgs(checked.project) : []),
      ...args,
      '--json'
    ])
    const { stdout, stderr, failure } = await exec(
      launch,
      settings.projectFolder ?? undefined,
      signal
    )
    if (failure && stdout === '') {
      const message = isMissing(failure)
        ? await missingMessage(launch, settings)
        : `Cannot run ${launch.command}: ${failure}`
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

function storeOriginOf(settings: PlannerSettings): PlannerStoreOrigin {
  if (process.env.ORCA_PLANNER_STORE?.trim() || process.env.ORCA_PLANNER_HOME?.trim()) {
    return 'env'
  }
  return settings.storeFolder ? 'setting' : 'default'
}

/** The folder holding the plans the engine reads and writes for the Planner page. */
export async function readPlannerStorePath(): Promise<string | null> {
  return plannerStorePath(await plannerHomeEnv(app.getPath('userData')))
}

/** The CLI version and plan store, or why neither can be read. */
export async function readPlannerInfo(settings: PlannerSettings): Promise<PlannerInfo> {
  const base = { cliPath: settings.cliPath, storeOrigin: storeOriginOf(settings) }
  const launch = await resolveLaunch(settings, ['--version'])
  const { stdout, failure } = await exec(
    launch,
    settings.projectFolder ?? undefined,
    undefined,
    SETUP_TIMEOUT_MS
  )
  const version = /\d+\.\d+\.\d+\S*/.exec(stdout)?.[0] ?? null
  if (failure || version === null) {
    return {
      ...base,
      available: false,
      version: null,
      storePath: null,
      reason: isMissing(failure) ? 'missing' : 'failed',
      ...(isMissing(failure) ? { guidance: await missingMessage(launch, settings) } : {})
    }
  }
  return {
    ...base,
    available: true,
    version,
    storePath: await readPlannerStorePath()
  }
}

/** Parses the CLI's stdout into its envelope; anything that is not an envelope is a `bad_output` error. */
export function parsePlannerStdout(stdout: string, stderr = ''): CliEnvelope {
  return parseCliEnvelope(stdout, stderr)
}
