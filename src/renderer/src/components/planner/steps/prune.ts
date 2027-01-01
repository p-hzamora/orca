import type { Scope } from '../domain/scope'

export type Pruned = { layer: string; removed: string[]; kept: Record<string, string[]> }

/** `step prune` works on one store at a time; `--user` picks the user's. */
export function pruneCommands(scope: Scope): string[][] {
  const project = ['step-definition', 'prune', '--yes']
  const user = ['step-definition', 'prune', '--user', '--yes']
  return scope === 'project' ? [project] : scope === 'user' ? [user] : [project, user]
}

export function pruneSummary(results: Pruned[]): {
  removed: string[]
  kept: { ref: string; users: string[] }[]
} {
  return {
    removed: results.flatMap((r) => r.removed),
    kept: results.flatMap((r) => Object.entries(r.kept).map(([ref, users]) => ({ ref, users })))
  }
}
