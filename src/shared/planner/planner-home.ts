import { randomUUID } from 'node:crypto'
import { cp, readFile, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false
  )
}

// Parallel calls in one process share one copy.
const imports = new Map<string, Promise<void>>()

async function importStore(legacyHome: string, target: string): Promise<void> {
  // Copy beside the target, then rename, so an interrupted copy never passes for the store.
  const staging = `${target}.import-${randomUUID()}`
  try {
    await cp(legacyHome, staging, { recursive: true, verbatimSymlinks: true })
    await rename(staging, target)
  } catch {
    await rm(staging, { recursive: true, force: true }).catch(() => undefined)
  }
}

/** Tells the engine that Orca started it, so plans, tasks and evidence default to ORCA_PLANNER_HOME. */
export const PLANNER_CENTRAL_ENV = 'ORCA_PLANNER_CENTRAL'

/** The store folder chosen on the Planner page, kept in the settings file the page writes; null when unset or unreadable. */
async function chosenStoreFolder(userDataPath: string): Promise<string | null> {
  try {
    const raw: unknown = JSON.parse(
      await readFile(join(userDataPath, 'planner', 'settings.json'), 'utf8')
    )
    const folder =
      typeof raw === 'object' && raw !== null && 'storeFolder' in raw ? raw.storeFolder : null
    // A line break would smuggle extra paths into the engine env.
    return typeof folder === 'string' && isAbsolute(folder) && !/[\r\n]/.test(folder)
      ? folder
      : null
  } catch {
    return null
  }
}

/** Env that keeps the engine's stores in Orca's data directory; an explicit ORCA_PLANNER_HOME wins, then the folder chosen on the Planner page. */
export async function plannerHomeEnv(
  userDataPath: string,
  env: NodeJS.ProcessEnv = process.env,
  legacyHome: string = join(homedir(), '.orca-planner')
): Promise<Record<string, string>> {
  const central = { [PLANNER_CENTRAL_ENV]: '1' }
  const explicit = env.ORCA_PLANNER_HOME?.trim()
  if (explicit) {
    return { ...central, ORCA_PLANNER_HOME: explicit }
  }
  const chosen = await chosenStoreFolder(userDataPath)
  if (chosen) {
    // The chosen folder holds plans only; workflows and steps stay in the default home.
    const workflowHome =
      env.ORCA_PLANNER_WORKFLOW_HOME?.trim() || (await defaultHome(userDataPath, legacyHome))
    return { ...central, ORCA_PLANNER_HOME: chosen, ORCA_PLANNER_WORKFLOW_HOME: workflowHome }
  }
  return { ...central, ORCA_PLANNER_HOME: await defaultHome(userDataPath, legacyHome) }
}

/** `<userData>/planner`, first copying the legacy home there when only the legacy one exists. */
async function defaultHome(userDataPath: string, legacyHome: string): Promise<string> {
  const target = join(userDataPath, 'planner')
  if (!(await exists(target)) && (await exists(legacyHome))) {
    const pending = imports.get(target) ?? importStore(legacyHome, target)
    imports.set(target, pending)
    await pending.finally(() => imports.delete(target))
    // Another process may have won the rename; otherwise keep using the old store, not an empty one.
    if (!(await exists(target))) {
      return legacyHome
    }
  }
  return target
}

/** Where the engine keeps plans for display: an explicit store, else the Orca-wide home. */
export function plannerStorePath(
  homeEnv: Record<string, string>,
  env: NodeJS.ProcessEnv = process.env
): string | null {
  const store = env.ORCA_PLANNER_STORE?.trim()
  if (store) {
    return store
  }
  return homeEnv.ORCA_PLANNER_HOME?.trim() || env.ORCA_PLANNER_HOME?.trim() || null
}
