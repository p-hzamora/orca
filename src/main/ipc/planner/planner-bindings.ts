import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { PlanBinding } from '../../../shared/planner/planner-channels'
import { isRecord } from '../../../shared/planner/planner-guards'

const RECEIPT = /^plan-.+\.json$/

/**
 * The plans bound to an Orca workspace in the project's plan store: the receipts `plan bind`
 * and `orca start PLAN_ID` save under `.orca-planner/workspaces/`. Unreadable receipts are skipped.
 */
export async function readPlanBindings(projectFolder: string | null): Promise<PlanBinding[]> {
  if (!projectFolder) {
    return []
  }
  const dir = path.join(projectFolder, '.orca-planner', 'workspaces')
  const names = await readdir(dir).catch(() => [])
  const bindings: PlanBinding[] = []
  for (const name of names.filter((n) => RECEIPT.test(n))) {
    try {
      const receipt: unknown = JSON.parse(await readFile(path.join(dir, name), 'utf8'))
      if (
        isRecord(receipt) &&
        typeof receipt.plan_id === 'string' &&
        typeof receipt.worktree === 'string'
      ) {
        bindings.push({ plan: receipt.plan_id, worktree: receipt.worktree })
      }
    } catch {
      // A receipt being written or hand-edited is skipped until it parses.
    }
  }
  return bindings
}
