import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { ProgramBinding } from '../../../shared/planner/planner-channels'
import { isRecord } from '../../../shared/planner/planner-guards'

const RECEIPT = /^program-.+\.json$/

/**
 * The programs bound to an Orca workspace in the project's plan store: the receipts `program bind`
 * and `orca start --program` save under `.orca-planner/workspaces/`. Unreadable receipts are skipped.
 */
export async function readProgramBindings(projectFolder: string | null): Promise<ProgramBinding[]> {
  if (!projectFolder) {
    return []
  }
  const dir = path.join(projectFolder, '.orca-planner', 'workspaces')
  const names = await readdir(dir).catch(() => [])
  const bindings: ProgramBinding[] = []
  for (const name of names.filter((n) => RECEIPT.test(n))) {
    try {
      const receipt: unknown = JSON.parse(await readFile(path.join(dir, name), 'utf8'))
      if (
        isRecord(receipt) &&
        receipt.kind === 'program' &&
        typeof receipt.subject === 'string' &&
        typeof receipt.worktree === 'string'
      ) {
        bindings.push({ program: receipt.subject, worktree: receipt.worktree })
      }
    } catch {
      // A receipt being written or hand-edited is skipped until it parses.
    }
  }
  return bindings
}
