import { spawnProcess } from '@orca/process-host'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { stripElectronRunAsNode } from '../runtime/orca-app-executable'
import type { CommandHandler } from '../dispatch/dispatch'

export const PLANNER_UV_MISSING_EXIT_CODE = 127

const ENGINE_MARKER = 'pyproject.toml'
const DEV_ENGINE_SEGMENTS = ['src', 'cli', 'planner', 'engine']

export type PlannerLaunch = { command: string; args: string[]; engineDir: string | null }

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

export function buildPlannerLaunch(args: string[], engineDir: string | null): PlannerLaunch {
  if (!engineDir) {
    return { command: 'orca-planner', args, engineDir }
  }
  return {
    command: 'uv',
    args: ['run', '--project', engineDir, '--frozen', 'orca-planner', ...args],
    engineDir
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
  const launch = buildPlannerLaunch(args, findPlannerEngineDir())
  return new Promise((resolveExit) => {
    // Inherited stdio keeps the engine's JSON envelope and exit code byte-for-byte unchanged.
    const child = spawnProcess({
      program: launch.command,
      args: launch.args,
      cwd,
      stdio: 'inherit',
      env: stripElectronRunAsNode(process.env)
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
