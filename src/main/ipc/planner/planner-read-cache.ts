/** Answers the board's repeated reads from memory while the plan store is unchanged: every engine call starts a Python process. */
import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { PlannerRunReply } from '#shared/planner/planner-channels'
import { isErrnoCode } from '#shared/planner/planner-guards'

const STORE_READS: ReadonlySet<string> = new Set([
  'plan list',
  'plan show',
  'task list',
  'task show',
  'task events'
])
// Replies also depend on things outside the store, such as the installed skills.
const MAX_AGE_MS = 60_000
const STORAGE_TABLE = /^\s*(\[\s*["']?storage\b|["']?storage["']?\s*[.=])/m

/** Environment that can move the plans, or the config that places them, away from Orca's own folder. */
export const STORE_OVERRIDES = [
  'ORCA_PLANNER_STORE',
  'ORCA_PLANNER_BACKEND',
  'ORCA_PLANNER_ENV_FILE',
  'ORCA_PLANNER_PROJECT'
]

type Entry = { stamp: string; at: number; reply: Promise<PlannerRunReply> }

const entries = new Map<string, Entry>()

export function isStoreRead(argv: readonly string[]): boolean {
  return argv[0] === 'instructions' || STORE_READS.has(argv.slice(0, 2).join(' '))
}

async function fileStamp(file: string): Promise<string> {
  try {
    const info = await stat(file, { bigint: true })
    return `${file}:${info.ino}:${info.size}:${info.mtimeNs}`
  } catch (error) {
    if (isErrnoCode(error, 'ENOENT')) {
      return ''
    }
    throw error
  }
}

async function documentStamps(folder: string, names: readonly string[]): Promise<string[] | null> {
  let ids: string[]
  try {
    ids = await readdir(folder)
  } catch (error) {
    if (isErrnoCode(error, 'ENOENT')) {
      return null
    }
    throw error
  }
  return Promise.all(
    ids.sort().flatMap((id) => names.map((name) => fileStamp(path.join(folder, id, name))))
  )
}

/**
 * Changes whenever a plan, a task, its events or the project config change. Null when the engine may
 * keep its plans somewhere other than files in `home`, so nothing can vouch for a cached reply.
 */
export async function plannerStoreStamp(
  home: string,
  cwd: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<string | null> {
  if (STORE_OVERRIDES.some((name) => env[name])) {
    return null
  }
  const config = path.join(cwd, '.orca-planner', 'config.toml')
  try {
    const configStamp = await fileStamp(config)
    if (configStamp !== '' && STORAGE_TABLE.test(await readFile(config, 'utf8'))) {
      return null
    }
    const tasks = await documentStamps(path.join(home, 'tasks'), ['task.json', 'events.jsonl'])
    const plans = await documentStamps(path.join(home, 'plans'), ['plan.json'])
    if (tasks === null && plans === null) {
      return null
    }
    return JSON.stringify([configStamp, tasks, plans])
  } catch {
    return null
  }
}

/** `stamp` must be taken before `read` runs, so a write during the read makes the next poll read again. */
export function readThroughCache(
  key: string,
  stamp: string,
  read: () => Promise<PlannerRunReply>
): Promise<PlannerRunReply> {
  const now = Date.now()
  for (const [id, entry] of entries) {
    if (now - entry.at >= MAX_AGE_MS) {
      entries.delete(id)
    }
  }
  const hit = entries.get(key)
  if (hit?.stamp === stamp) {
    return hit.reply
  }
  const entry: Entry = { stamp, at: now, reply: read() }
  entries.set(key, entry)
  const forget = (): void => {
    if (entries.get(key) === entry) {
      entries.delete(key)
    }
  }
  entry.reply.then((reply) => {
    if (!reply.ok) {
      forget()
    }
  }, forget)
  return entry.reply
}
