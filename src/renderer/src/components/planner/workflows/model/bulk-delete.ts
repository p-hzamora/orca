import type { DeletePreview } from './delete-preview'
import { parseRef } from './delete-preview'

/** A workflow that stays, and who runs it from outside the selection. */
export type HeldWorkflow = { readonly id: string; readonly by: readonly string[] }

export type BulkPlan = {
  /** In the order they can be deleted: a workflow goes before the ones it runs. */
  readonly remove: readonly DeletePreview[]
  readonly held: readonly HeldWorkflow[]
  /** The workflows of this store to select as well, so nothing is held any more. */
  readonly missing: readonly string[]
  /** Tasks made from a deleted workflow; they keep their own copy. */
  readonly tasks: number
}

/** The workflows that run `preview`, each once; one in another project keeps its path. */
function usersOf(preview: DeletePreview): { id: string; project: string | null }[] {
  const users = preview.workflows
    .filter((use) => parseRef(use.uses).id === preview.id)
    .map((use) => ({ id: parseRef(use.workflow).id, project: use.project }))
  return [...new Map(users.map((user) => [`${user.id}:${user.project ?? ''}`, user])).values()]
}

/** What a delete of every previewed workflow can do, and what keeps the others. */
export function planBulkDelete(previews: readonly DeletePreview[]): BulkPlan {
  const held = new Map<string, string[]>()
  let left = [...previews]
  // One that stays holds the ones it runs, so look again until nothing more is held.
  for (let before = -1; before !== held.size;) {
    before = held.size
    const ids = new Set(left.map((p) => p.id))
    for (const preview of left) {
      const outside = usersOf(preview).filter((user) => user.project !== null || !ids.has(user.id))
      if (outside.length > 0) {
        held.set(
          preview.id,
          outside.map((user) => (user.project ? `${user.id} (${user.project})` : user.id))
        )
      }
    }
    left = left.filter((p) => !held.has(p.id))
  }

  const remove: DeletePreview[] = []
  while (left.length > 0) {
    const ids = new Set(left.map((p) => p.id))
    const free = left.filter(
      (p) => !usersOf(p).some((user) => user.id !== p.id && ids.has(user.id))
    )
    // Workflows cannot run each other in a circle; if a store says so, the CLI decides.
    const next = free.length > 0 ? free : left
    remove.push(...next)
    left = left.filter((p) => !next.includes(p))
  }

  const selected = new Set(previews.map((p) => p.id))
  const chain = previews
    .filter((p) => held.has(p.id))
    .flatMap((p) => p.workflows)
    .filter((use) => use.project === null)
    .map((use) => parseRef(use.workflow).id)
  return {
    remove,
    held: [...held].map(([id, by]) => ({ id, by })),
    missing: [...new Set(chain)].filter((id) => !selected.has(id)),
    // A task counts for the workflow it was made from and for every one nested in it.
    tasks: new Set(remove.flatMap((p) => p.tasks)).size
  }
}
