/** Who uses a step, and the name a private copy of it gets. */
import type { StepDefinitionEntry } from '#shared/planner/planner-types'

const MAX_ID = 64

/** The workflows that use this version, each once: two versions of a workflow are one user. */
export function workflowsUsing(entry: Pick<StepDefinitionEntry, 'pinned_by'>): string[] {
  const names = entry.pinned_by.map((user) => user.replace(/^workflow:/, '').replace(/@\d+/, ''))
  return [...new Set(names)].sort()
}

/** `ID-WORKFLOW`, cut to the length an ID may have, with a number when it is taken. */
export function privateCopyId(
  stepId: string,
  workflowId: string,
  taken: ReadonlySet<string>
): string {
  const named = (suffix: string): string =>
    `${`${stepId}-${workflowId}`.slice(0, MAX_ID - suffix.length).replace(/-+$/, '')}${suffix}`
  let id = named('')
  for (let n = 2; taken.has(id); n++) {
    id = named(`-${n}`)
  }
  return id
}
