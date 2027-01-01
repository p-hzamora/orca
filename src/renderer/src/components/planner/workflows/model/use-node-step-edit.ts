import { useState } from 'react'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import type { Draft } from './model'

/** The step editor opened from a workflow, and moving the workflow to the step it saved. */
export function useNodeStepEdit(a: {
  draft: Draft | null
  dirty: boolean
  fresh: boolean
  edit: (draft: Draft) => void
  saveRepinned: (draft: Draft) => Promise<boolean>
  refetch: () => Promise<unknown>
  /** A step changed in place can break an older version of the workflow, which the CLI lets pass. */
  recheck: () => void
}): {
  editing: string | null
  open: (stepRef: string) => void
  close: () => void
  saved: (entry: StepDefinitionEntry) => void
} {
  const [editing, setEditing] = useState<string | null>(null)
  const saved = (entry: StepDefinitionEntry): void => {
    const uses = `${entry.step.id}@${entry.step.version}`
    setEditing(null)
    if (!a.draft || uses === editing) {
      void a.refetch()
      a.recheck()
      return
    }
    const repinned = {
      ...a.draft,
      nodes: a.draft.nodes.map((n) => (n.uses === editing ? { ...n, uses } : n))
    }
    a.edit(repinned)
    // Other unsaved edits are the user's to save, so only a clean workflow is saved here.
    void (a.dirty || a.fresh ? a.refetch() : a.saveRepinned(repinned))
  }
  return { editing, open: setEditing, close: () => setEditing(null), saved }
}
