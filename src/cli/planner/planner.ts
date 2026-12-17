import { spawnProcess } from '@orca/process-host'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { stripElectronRunAsNode } from '../runtime/orca-app-executable'
import type { CommandHandler } from '../dispatch/dispatch'

export const PLANNER_UV_MISSING_EXIT_CODE = 127

const ENGINE_MARKER = 'pyproject.toml'
const DEV_ENGINE_SEGMENTS = ['src', 'cli', 'planner', 'engine']

export type PlannerLaunch = {
  command: string
  args: string[]
  engineDir: string | null
  env: Record<string, string>
}

function isEngineDir(dir: string): boolean {
  return existsSync(join(dir, ENGINE_MARKER))
}

function readResourcesPath(): string | undefined {
  // resourcesPath exists only under Electron; node's Process type does not declare it.
  const value: unknown = Reflect.get(process, 'resourcesPath')
  return typeof value === 'string' ? value : undefined
}

export function findPlannerEngineDir(
  resourcesPath: string | undefined = readResourcesPath(),
  searchFrom: string = __dirname
): string | null {
  // Packaged builds ship the engine as resources/planner (electron-builder extraResources).
  if (resourcesPath && isEngineDir(join(resourcesPath, 'planner'))) {
    return join(resourcesPath, 'planner')
  }
  // Dev: walk up from the compiled CLI to the repo's engine checkout.
  let dir = resolve(searchFrom)
  for (;;) {
    const candidate = join(dir, ...DEV_ENGINE_SEGMENTS)
    if (isEngineDir(candidate)) {
      return candidate
    }
    const parent = dirname(dir)
    if (parent === dir) {
      return null
    }
    dir = parent
  }
}

export function userCacheRoot(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir()
): string {
  if (platform === 'win32') {
    return env.LOCALAPPDATA?.trim() || join(home, 'AppData', 'Local')
  }
  if (platform === 'darwin') {
    return join(home, 'Library', 'Caches')
  }
  return env.XDG_CACHE_HOME?.trim() || join(home, '.cache')
}

// Keyed by the engine's lock and manifest so an Orca upgrade that ships a new engine gets a fresh env.
export function packagedPlannerEnvDir(
  engineDir: string,
  cacheRoot: string = userCacheRoot()
): string {
  const hash = createHash('sha256')
  for (const file of ['uv.lock', ENGINE_MARKER]) {
    hash.update(readFileSync(join(engineDir, file)))
  }
  return join(cacheRoot, 'orca', 'planner-engine', hash.digest('hex').slice(0, 16))
}

export function buildPlannerLaunch(
  args: string[],
  engineDir: string | null,
  packaged: boolean = false
): PlannerLaunch {
  if (!engineDir) {
    return { command: 'orca-planner', args, engineDir, env: {} }
  }
  const run = ['run', '--project', engineDir, '--frozen']
  if (!packaged) {
    return { command: 'uv', args: [...run, 'orca-planner', ...args], engineDir, env: {} }
  }
  // The packaged engine is read-only (AppImage mount, signed mac bundle): keep the venv out of it and import a built copy, not an editable link.
  return {
    command: 'uv',
    args: [...run, '--no-editable', 'orca-planner', ...args],
    engineDir,
    env: { UV_PROJECT_ENVIRONMENT: packagedPlannerEnvDir(engineDir) }
  }
}

function missingToolMessage(launch: PlannerLaunch): string {
  if (launch.command === 'uv') {
    return [
      'orca planner needs `uv` (https://docs.astral.sh/uv/) to run the bundled planner engine, but it was not found on PATH.',
      'Install it, then retry:',
      '  macOS/Linux: curl -LsSf https://astral.sh/uv/install.sh | sh',
      '  Windows:     powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"',
      '  Or:          brew install uv   /   pipx install uv',
      'Orca does not install uv for you.'
    ].join('\n')
  }
  return [
    'orca planner could not find a planner engine: no bundled engine and no `orca-planner` on PATH.',
    'Reinstall Orca, or put an orca-planner on PATH (for example `uv tool install --editable <engine checkout>`).'
  ].join('\n')
}

export function runPlanner(args: string[], cwd: string): Promise<number> {
  const engineDir = findPlannerEngineDir()
  const resourcesPath = readResourcesPath()
  const packaged = engineDir !== null && engineDir === join(resourcesPath ?? '', 'planner')
  const launch = buildPlannerLaunch(args, engineDir, packaged)
  return new Promise((resolveExit) => {
    // Inherited stdio keeps the engine's JSON envelope and exit code byte-for-byte unchanged.
    const child = spawnProcess({
      program: launch.command,
      args: launch.args,
      cwd,
      stdio: 'inherit',
      env: { ...stripElectronRunAsNode(process.env), ...launch.env }
    })
    child.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        process.stderr.write(`${missingToolMessage(launch)}\n`)
        resolveExit(PLANNER_UV_MISSING_EXIT_CODE)
        return
      }
      process.stderr.write(`orca planner failed to start ${launch.command}: ${error.message}\n`)
      resolveExit(1)
    })
    child.once('exit', (code, signal) =>
      resolveExit(typeof code === 'number' ? code : signal ? 1 : 0)
    )
  })
}

export const PLANNER_HANDLERS: Record<string, CommandHandler> = {
  planner: async ({ rawArgs, cwd }) => {
    process.exitCode = await runPlanner(rawArgs ?? [], cwd)
  }
}
