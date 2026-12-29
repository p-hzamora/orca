// Shared by main and the CLI; Node only, so the renderer must not import it.
import { createHash } from 'node:crypto'
import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const ENGINE_MARKER = 'pyproject.toml'
// Pinned so a new Python without engine wheels cannot break a first run.
const PYTHON_VERSION = '3.13'
const DEV_ENGINE_SEGMENTS = ['src', 'cli', 'planner', 'engine']

export type PlannerLaunch = {
  command: string
  args: string[]
  engineDir: string | null
  env: Record<string, string>
}

function isReadable(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false
  )
}

function isEngineDir(dir: string): Promise<boolean> {
  return isReadable(join(dir, ENGINE_MARKER))
}

export function readResourcesPath(): string | undefined {
  // resourcesPath exists only under Electron; node's Process type does not declare it.
  const value: unknown = Reflect.get(process, 'resourcesPath')
  return typeof value === 'string' ? value : undefined
}

export async function findPlannerEngineDir(
  resourcesPath: string | undefined = readResourcesPath(),
  searchFrom: string = __dirname
): Promise<string | null> {
  // Packaged builds ship the engine as resources/planner (electron-builder extraResources).
  if (resourcesPath && (await isEngineDir(join(resourcesPath, 'planner')))) {
    return join(resourcesPath, 'planner')
  }
  // Dev: walk up from the compiled CLI to the repo's engine checkout.
  let dir = resolve(searchFrom)
  for (;;) {
    const candidate = join(dir, ...DEV_ENGINE_SEGMENTS)
    if (await isEngineDir(candidate)) {
      return candidate
    }
    const parent = dirname(dir)
    if (parent === dir) {
      return null
    }
    dir = parent
  }
}

/** The uv shipped in resources/bin, else the one on PATH (dev checkouts). */
export async function plannerUvProgram(
  resourcesPath: string | undefined = readResourcesPath(),
  platform: NodeJS.Platform = process.platform
): Promise<string> {
  const bundled = resourcesPath
    ? join(resourcesPath, 'bin', platform === 'win32' ? 'uv.exe' : 'uv')
    : null
  return bundled && (await isReadable(bundled)) ? bundled : 'uv'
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
export async function packagedPlannerEnvDir(
  engineDir: string,
  cacheRoot: string = userCacheRoot()
): Promise<string> {
  const hash = createHash('sha256')
  for (const file of ['uv.lock', ENGINE_MARKER]) {
    hash.update(await readFile(join(engineDir, file)))
  }
  return join(cacheRoot, 'orca', 'planner-engine', hash.digest('hex').slice(0, 16))
}

export async function buildPlannerLaunch(
  args: string[],
  engineDir: string | null,
  packaged: boolean = false
): Promise<PlannerLaunch> {
  if (!engineDir) {
    return { command: 'orca-planner', args, engineDir, env: {} }
  }
  const uv = await plannerUvProgram()
  const run = ['run', '--project', engineDir, '--frozen']
  if (!packaged) {
    return { command: uv, args: [...run, 'orca-planner', ...args], engineDir, env: {} }
  }
  // The packaged engine is read-only (AppImage mount, signed mac bundle): keep the venv out of it and import a built copy, not an editable link.
  return {
    command: uv,
    args: [
      ...run,
      '--no-editable',
      '--no-dev',
      '--python',
      PYTHON_VERSION,
      'orca-planner',
      ...args
    ],
    engineDir,
    env: { UV_PROJECT_ENVIRONMENT: await packagedPlannerEnvDir(engineDir) }
  }
}
