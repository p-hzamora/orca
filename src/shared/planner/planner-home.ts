import { randomUUID } from 'node:crypto'
import { cp, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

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

/** Env that keeps the engine's stores in Orca's data directory; an explicit ORCA_PLANNER_HOME wins. */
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
  const target = join(userDataPath, 'planner')
  if (!(await exists(target)) && (await exists(legacyHome))) {
    const pending = imports.get(target) ?? importStore(legacyHome, target)
    imports.set(target, pending)
    await pending.finally(() => imports.delete(target))
    // Another process may have won the rename; otherwise keep using the old store, not an empty one.
    if (!(await exists(target))) {
      return { ...central, ORCA_PLANNER_HOME: legacyHome }
    }
  }
  return { ...central, ORCA_PLANNER_HOME: target }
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
