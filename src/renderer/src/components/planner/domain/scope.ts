/**
 * StepDefinition scope: which workflow store layer a step (or workflow) lives in. orca-planner has two:
 * `project` (this repo's `.orca-planner`) and `user` (the store shared by every project). The step
 * library and Manage steps filter by it; the choice is kept per browser.
 */

// Domain: pure.
export type Scope = 'all' | 'project' | 'user'
export const SCOPES: Scope[] = ['all', 'project', 'user']

/** Whether an entry of `layer` shows under `scope`; an unknown layer shows only under All. */
export const inScope = (layer: string, scope: Scope): boolean => scope === 'all' || layer === scope

export function scopeCounts(entries: { layer: string }[]): Record<Scope, number> {
  const counts: Record<Scope, number> = { all: entries.length, project: 0, user: 0 }
  for (const { layer } of entries) {
    if (layer === 'project' || layer === 'user') {
      counts[layer]++
    }
  }
  return counts
}

// Infrastructure: the choice kept per window.
export const SCOPE_KEY = 'orca-planner:step-scope'

export function loadScope(): Scope {
  try {
    return SCOPES.find((s) => s === localStorage.getItem(SCOPE_KEY)) ?? 'all'
  } catch {
    return 'all'
  }
}

export function saveScope(s: Scope): void {
  try {
    localStorage.setItem(SCOPE_KEY, s)
  } catch {
    // No storage (private mode, quota): the choice lasts for this page only.
  }
}

/** One step per store: the same ID can live in both. */
export const stepKey = (entry: { step: { id: string }; layer: string }): string =>
  `${entry.layer}:${entry.step.id}`
