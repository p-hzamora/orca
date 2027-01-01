/**
 * The coordinator terminals the planner opened, one JSON file per plan in Orca's user-data folder, so
 * that Stop plan finds them again, also after a restart.
 */
import { app } from 'electron'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isErrnoCode, isRecord } from '#shared/planner/planner-guards'
import { validLayoutId } from './planner-layouts'

export type CoordinatorTerminal = {
  /** The plan store, because two stores may use the same plan ID. */
  readonly store: string
  readonly handle: string
  /** Outlives the handle, which changes when Orca restarts. */
  readonly tabId: string | null
}

function coordinatorsFile(planId: string): string {
  if (!validLayoutId(planId)) {
    throw new Error('Bad plan id.')
  }
  return path.join(app.getPath('userData'), 'planner', 'coordinators', `${planId}.json`)
}

function toTerminal(value: unknown): CoordinatorTerminal | null {
  return isRecord(value) && typeof value.store === 'string' && typeof value.handle === 'string'
    ? {
        store: value.store,
        handle: value.handle,
        tabId: typeof value.tabId === 'string' ? value.tabId : null
      }
    : null
}

async function readAll(planId: string): Promise<CoordinatorTerminal[]> {
  try {
    const saved: unknown = JSON.parse(await readFile(coordinatorsFile(planId), 'utf8'))
    return Array.isArray(saved) ? saved.map(toTerminal).filter((x) => x !== null) : []
  } catch (error) {
    if (isErrnoCode(error, 'ENOENT') || error instanceof SyntaxError) {
      return []
    }
    throw error
  }
}

async function writeAll(planId: string, terminals: readonly CoordinatorTerminal[]): Promise<void> {
  const file = coordinatorsFile(planId)
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, JSON.stringify(terminals, null, 2))
  await rename(tmp, file)
}

export async function readCoordinators(
  planId: string,
  store: string
): Promise<CoordinatorTerminal[]> {
  return (await readAll(planId)).filter((terminal) => terminal.store === store)
}

export async function addCoordinator(planId: string, terminal: CoordinatorTerminal): Promise<void> {
  await writeAll(planId, [...(await readAll(planId)), terminal])
}

export async function forgetCoordinators(
  planId: string,
  handles: ReadonlySet<string>
): Promise<void> {
  await writeAll(
    planId,
    (await readAll(planId)).filter((terminal) => !handles.has(terminal.handle))
  )
}
