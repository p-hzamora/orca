import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { PlanBinding } from '#shared/planner/planner-channels'
import { isRecord } from '#shared/planner/planner-guards'

const RECEIPT = /^plan-.+\.json$/
const ANY_RECEIPT = /\.json$/

/**
 * The plans bound to an Orca workspace in the plan store: the receipts `plan bind` and
 * `orca start PLAN_ID` save under `workspaces/` of the store folder. Unreadable receipts are skipped.
 */
export async function readPlanBindings(storeFolder: string | null): Promise<PlanBinding[]> {
  if (!storeFolder) {
    return []
  }
  const dir = path.join(storeFolder, 'workspaces')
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
        bindings.push({
          plan: receipt.plan_id,
          worktree: receipt.worktree,
          ...(typeof receipt.project === 'string' && receipt.project !== ''
            ? { project: receipt.project }
            : {})
        })
      }
    } catch {
      // A receipt being written or hand-edited is skipped until it parses.
    }
  }
  return bindings
}

/** The terminals `orca start` opened to coordinate the plan and its tasks, from the same receipts. */
export async function readPlanTerminals(storeFolder: string, planId: string): Promise<string[]> {
  const dir = path.join(storeFolder, 'workspaces')
  const names = await readdir(dir).catch(() => [])
  const terminals: string[] = []
  for (const name of names.filter((n) => ANY_RECEIPT.test(n))) {
    try {
      const receipt: unknown = JSON.parse(await readFile(path.join(dir, name), 'utf8'))
      if (
        isRecord(receipt) &&
        receipt.plan_id === planId &&
        typeof receipt.terminal === 'string' &&
        receipt.terminal !== ''
      ) {
        terminals.push(receipt.terminal)
      }
    } catch {
      // Skipped like an unreadable binding.
    }
  }
  return terminals
}
