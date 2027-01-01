import type { Dispatch, SetStateAction } from 'react'
import { cleanLayout, type SavedLayout } from '../layout-store'
import type { Draft, Point } from '../model/model'
import { pruneRoutes, type Routes } from '../model/route'
import { edgeIds } from '../model/editor-init'
import type { WorkflowEditorProps } from '../ui/WorkflowEditor'
import { useGroupFlow } from './use-group-flow'
import { useImportFlow } from './use-import-flow'
import { useLayoutPersistence } from './use-layout-persistence'
import { useShareActions } from './use-share-actions'

export type EditorExtras = {
  layoutReady: boolean
  taken: ReadonlySet<string>
  share: ReturnType<typeof useShareActions>
  group: ReturnType<typeof useGroupFlow>
  importer: ReturnType<typeof useImportFlow>
}

/** Saved layouts, group, import and share for one editor, so the editor itself only wires them. */
export function useEditorExtras(a: {
  draft: Draft | null
  fresh: boolean
  /** The editor's props: the workflow and step catalogs and their refetchers. */
  props: Pick<
    WorkflowEditorProps,
    'shown' | 'ids' | 'allSteps' | 'allWorkflows' | 'refetchList' | 'refetchShow'
  >
  view: { positions: Record<string, Point>; routes: Routes; foldLen: number | null }
  set: {
    positions: Dispatch<SetStateAction<Record<string, Point>>>
    routes: Dispatch<SetStateAction<Routes>>
    foldLen: (n: number | null) => void
  }
  keepSaved: () => void
  setDirty: (dirty: boolean) => void
  openDraft: (id: string) => void
}): EditorExtras {
  const { draft, view, set, props } = a
  const applySaved = (saved: SavedLayout | null): void => {
    if (!saved || !draft || !draft.nodes.every((n) => saved.positions[n.id])) {
      return
    }
    const known = cleanLayout(saved)
    set.positions((all) => ({ ...all, ...known.positions }))
    set.routes(pruneRoutes(known.routes, edgeIds(draft)))
    set.foldLen(known.fold ?? view.foldLen)
    a.keepSaved()
  }
  const layout = useLayoutPersistence({
    workflowId: draft?.id ?? null,
    current: { positions: view.positions, routes: view.routes, fold: view.foldLen },
    onLoaded: applySaved
  })
  const taken = new Set(props.ids)
  const group = useGroupFlow({
    draft,
    shown: a.fresh ? undefined : props.shown,
    taken,
    catalog: { steps: props.allSteps, workflows: props.allWorkflows },
    onGrouped: () => {
      a.setDirty(false)
      void props.refetchList().then(() => props.refetchShow())
    }
  })
  const importer = useImportFlow({ onOpenDraft: a.openDraft, refreshCatalog: props.refetchList })
  return {
    layoutReady: layout.status === 'ready',
    taken,
    share: useShareActions(draft?.id ?? null),
    group,
    importer
  }
}
