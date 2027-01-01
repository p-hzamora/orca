/** What holds a workflow, as `workflow delete --preview` reports it. */
export type WorkflowUse = {
  /** `ID@VERSION` of the workflow that runs `uses` as a node. */
  workflow: string
  uses: string
  /** Set when it is saved in another project, which is not changed from here. */
  project: string | null
}

export type DeletePreview = {
  id: string
  layer: string
  versions: number[]
  workflows: WorkflowUse[]
  tasks: string[]
}

export type UseRow = WorkflowUse & { key: string; users: UseRow[] }

function rowsUsing(ref: string, uses: readonly WorkflowUse[], above: readonly string[]): UseRow[] {
  return uses
    .filter((use) => use.uses === ref && !above.includes(use.workflow))
    .map((use) => ({
      ...use,
      key: `${use.workflow}:${use.project ?? ''}`,
      users: use.project ? [] : rowsUsing(use.workflow, uses, [...above, use.workflow])
    }))
}

/** The workflows that use it, each with the ones that use that one in turn. */
export function usageTree(preview: DeletePreview): UseRow[] {
  const rows = preview.versions.flatMap((version) => {
    const ref = `${preview.id}@${version}`
    return rowsUsing(ref, preview.workflows, [ref])
  })
  return [...new Map(rows.map((row) => [row.key, row])).values()]
}

export function parseRef(ref: string): { id: string; version: number } {
  const at = ref.lastIndexOf('@')
  return { id: ref.slice(0, at), version: Number(ref.slice(at + 1)) }
}
