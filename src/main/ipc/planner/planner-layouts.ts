/**
 * Diagram layouts, one JSON file per workflow, in Orca's user-data folder. They are the editor's own
 * data, never the workflow's, so they stay out of the orca-planner store.
 */
import { app } from 'electron'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { isErrnoCode } from '../../../shared/planner/planner-guards'

const LAYOUT_ID = /^[A-Za-z0-9][\w.-]{0,127}$/
const MAX_BYTES = 2_000_000

export function validLayoutId(id: unknown): id is string {
  return typeof id === 'string' && LAYOUT_ID.test(id) && !id.includes('..')
}

function layoutsDir(): string {
  return path.join(app.getPath('userData'), 'planner', 'layouts')
}

function layoutFile(id: string): string {
  if (!validLayoutId(id)) {
    throw new Error(`Bad layout id '${String(id)}'.`)
  }
  return path.join(layoutsDir(), `${id}.json`)
}

/** The saved layout, or null when the workflow has none yet. */
export async function readLayouts(id: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(layoutFile(id), 'utf8'))
  } catch (error) {
    if (isErrnoCode(error, 'ENOENT')) {
      return null
    }
    throw error
  }
}

/** Written whole through a temporary file, so a reader never sees half of it. */
export async function saveLayout(id: string, layout: unknown): Promise<void> {
  if (typeof layout !== 'object' || layout === null || Array.isArray(layout)) {
    throw new Error('A layout is a JSON object.')
  }
  const text = JSON.stringify(layout, null, 2)
  if (text.length > MAX_BYTES) {
    throw new Error('Layout too large.')
  }
  const file = layoutFile(id)
  await mkdir(layoutsDir(), { recursive: true })
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, text)
  await rename(tmp, file)
}
