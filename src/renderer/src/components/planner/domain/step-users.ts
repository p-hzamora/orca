/** Who uses a step or a nested workflow, and the name a private copy of it gets. */
import type { StepDefinitionEntry } from '#shared/planner/planner-types'

const MAX_ID = 64

/** The workflows that use this version, each once: two versions of a workflow are one user. */
export function workflowsUsing(entry: Pick<StepDefinitionEntry, 'pinned_by'>): string[] {
  const names = entry.pinned_by.map((user) => user.replace(/^workflow:/, '').replace(/@\d+/, ''))
  return [...new Set(names)].sort()
}

/** A workflow that runs another one as a node. */
export type NestingWorkflow = {
  name: string
  /** The newest version that uses it; null in another project, which is not changed from here. */
  version: number | null
}

/** The workflows that run this version as a node, each once. Tasks keep their own copy. */
export function workflowsNesting(pinnedBy: readonly string[]): NestingWorkflow[] {
  const found = new Map<string, number | null>()
  for (const user of pinnedBy) {
    const match = /^workflow:([^@]+)@(\d+)( \(.+\))?$/.exec(user)
    if (match) {
      const [, id, version, project] = match
      found.set(
        `${id}${project ?? ''}`,
        project ? null : Math.max(found.get(id) ?? 0, Number(version))
      )
    }
  }
  return [...found]
    .map(([name, version]) => ({ name, version }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** `ID-WORKFLOW`, cut to the length an ID may have, with a number when it is taken. */
export function privateCopyId(id: string, workflowId: string, taken: ReadonlySet<string>): string {
  const named = (suffix: string): string =>
    `${`${id}-${workflowId}`.slice(0, MAX_ID - suffix.length).replace(/-+$/, '')}${suffix}`
  let copy = named('')
  for (let n = 2; taken.has(copy); n++) {
    copy = named(`-${n}`)
  }
  return copy
}
