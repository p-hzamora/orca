import type { StepDefinitionEntry, WorkflowShow } from '#shared/planner/planner-types'
import { checkPage, screenPage } from '../page/page'
import type { Target } from '../page/settings'
import { nextSpot, nodeForRef } from './add-step'
import { edgeIds } from './editor-init'
import type { TerminalText } from './layout'
import type { Direction, Draft, Point } from './model'
import { pruneRoutes, type Route } from './route'
import { prune } from './subflow'
import type { useCanvasLayout } from './use-canvas-layout'
import type { CanvasView } from './use-canvas-view'
import type { EditorDoc } from './use-editor-doc'

/** The editor's own changes to the open draft: steps, routes and how the flow is laid out. */
export function useDraftEdits(a: {
  doc: EditorDoc
  view: CanvasView
  setSelected: (id: string | null) => void
  layout: Pick<ReturnType<typeof useCanvasLayout>, 'relayoutAll' | 'roomFor'>
  allSteps: StepDefinitionEntry[]
  allWorkflows: WorkflowShow[]
}): {
  route: (edgeId: string, r: Route | null) => void
  beforeRoute: () => void
  turn: (next: Direction) => void
  changeText: (next: TerminalText) => void
  changeTarget: (target: Target) => void
  edit: (d: Draft) => void
  addStep: (ref: string, at?: Point) => void
} {
  const { setSelected, layout, allSteps, allWorkflows } = a
  const { draft, setDraft, positions, setPositions, setRoutes, expanded, setExpanded } = a.doc
  const { setDirty, setIssues, history } = a.doc
  const { direction, terminalText, page, canvasSize } = a.view
  const { remember } = history

  const route = (edgeId: string, r: Route | null): void =>
    setRoutes((all) => {
      const rest = Object.fromEntries(Object.entries(all).filter(([k]) => k !== edgeId))
      return r ? { ...rest, [edgeId]: r } : rest
    })
  const beforeRoute = (): void => remember(false)

  const turn = (next: Direction): void => {
    a.view.setDirection(next)
    if (draft) {
      remember(false)
      layout.relayoutAll(draft, next, page)
    }
  }
  const changeText = (next: TerminalText): void => {
    if (next === terminalText) {
      return
    }
    a.view.setTerminalText(next)
    if (draft) {
      remember(false)
      layout.relayoutAll(draft, direction, page, next)
    }
  }
  const changeTarget = (tg: Target): void => {
    a.view.setTarget(tg)
    if (!draft || (tg && tg !== 'screen' && checkPage(tg).length)) {
      return
    }
    remember(false)
    const next = tg === 'screen' ? screenPage(canvasSize) : tg
    layout.relayoutAll(draft, direction, next)
  }

  const edit = (d: Draft): void => {
    remember()
    const repointed = d.nodes.find(
      (n) => expanded.has(n.id) && draft?.nodes.find((m) => m.id === n.id)?.uses !== n.uses
    )
    if (repointed) {
      layout.roomFor(repointed.id)
    }
    setExpanded((e) => prune(e, d.nodes))
    setDraft(d)
    setRoutes((all) => pruneRoutes(all, edgeIds(d)))
    setDirty(true)
    setIssues(null)
  }

  const addStep = (ref: string, at?: Point): void => {
    if (!draft) {
      return
    }
    const n = nodeForRef(
      ref,
      draft.nodes.map((x) => x.id),
      allSteps,
      allWorkflows
    )
    if (!n) {
      return
    }
    remember(false)
    setPositions({ ...positions, [n.id]: at ?? nextSpot(draft, positions, direction) })
    history.touch()
    edit({ ...draft, nodes: [...draft.nodes, n] })
    setSelected(n.id)
  }

  return { route, beforeRoute, turn, changeText, changeTarget, edit, addStep }
}
