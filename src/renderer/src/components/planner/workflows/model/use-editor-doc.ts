import { useState, type Dispatch, type SetStateAction } from 'react'
import type { InitialDoc } from './editor-init'
import type { Draft, Point } from './model'
import type { Routes } from './route'
import { useHistory, type History } from './use-history'
import type { Issue } from './workflow-actions'

type Setter<T> = Dispatch<SetStateAction<T>>

export type EditorDoc = {
  draft: Draft | null
  setDraft: Setter<Draft | null>
  positions: Record<string, Point>
  setPositions: Setter<Record<string, Point>>
  routes: Routes
  setRoutes: Setter<Routes>
  foldLen: number | null
  setFoldLen: Setter<number | null>
  /** Sub-workflow nodes drawn open. */
  expanded: Set<string>
  setExpanded: Setter<Set<string>>
  issues: Issue[] | null
  setIssues: Setter<Issue[] | null>
  dirty: boolean
  setDirty: Setter<boolean>
  history: History
}

/** The open draft with its arrangement, and undo over both. */
export function useEditorDoc(init: InitialDoc, fresh: boolean): EditorDoc {
  const [draft, setDraft] = useState<Draft | null>(init.draft)
  const [positions, setPositions] = useState<Record<string, Point>>(init.positions)
  const [routes, setRoutes] = useState<Routes>(init.routes)
  const [foldLen, setFoldLen] = useState<number | null>(init.foldLen)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [issues, setIssues] = useState<Issue[] | null>(init.issues)
  const [dirty, setDirty] = useState(fresh)
  const history = useHistory(
    draft ? { draft, positions, routes, expanded, foldLen } : null,
    (snap, from) => {
      if (snap.draft !== from.draft) {
        setDraft(snap.draft)
        setDirty(true)
        setIssues(null)
      }
      setPositions(snap.positions)
      setRoutes(snap.routes)
      setExpanded(snap.expanded)
      setFoldLen(snap.foldLen)
    }
  )
  return {
    draft,
    setDraft,
    positions,
    setPositions,
    routes,
    setRoutes,
    foldLen,
    setFoldLen,
    expanded,
    setExpanded,
    issues,
    setIssues,
    dirty,
    setDirty,
    history
  }
}
