/** Which plan each task belongs to: read-only from the project's plan store, since no CLI command lists it. */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { TaskPlan } from '../../../shared/planner/planner-channels'
import { isRecord } from '../../../shared/planner/planner-guards'

export async function readTaskPlans(projectFolder: string | null): Promise<TaskPlan[]> {
  if (!projectFolder) {
    return []
  }
  const dir = path.join(projectFolder, '.orca-planner', 'plans')
  const names = await readdir(dir).catch((): string[] => [])
  const found: TaskPlan[] = []
  for (const name of names) {
    try {
      const doc: unknown = JSON.parse(await readFile(path.join(dir, name, 'plan.json'), 'utf8'))
      if (isRecord(doc) && typeof doc.id === 'string' && Array.isArray(doc.tasks)) {
        for (const task of doc.tasks) {
          if (typeof task === 'string') {
            found.push({ task, plan: doc.id })
          }
        }
      }
    } catch {
      // A plan being written, or a store of another backend, is skipped.
    }
  }
  return found
}
