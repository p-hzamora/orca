import type { IncompleteStep, WorkflowShow } from '../../../../../../shared/planner/planner-types'
import type { TerminalText } from './layout'
import {
  emptyDraft,
  END,
  fromWorkflow,
  problems,
  START,
  terminalEdgeId,
  terminals,
  type Direction,
  type Draft,
  type Point
} from './model'
import { pageLayout } from '../page/fold'
import type { PageSpec } from '../page/page'
import { pruneRoutes, type Routes } from './route'
import type { Issue, Scope } from './workflow-actions'

export type Fresh = { id: string; scope: Scope }

export const edgeIds = (d: Draft): string[] => {
  const { starts, ends } = terminals(d)
  return [
    ...d.edges.map((e) => `${e.source}->${e.target}`),
    ...starts.map((id) => terminalEdgeId(START, id)),
    ...ends.map((id) => terminalEdgeId(id, END))
  ]
}

export type InitialDoc = {
  draft: Draft | null
  positions: Record<string, Point>
  routes: Routes
  foldLen: number | null
  issues: Issue[] | null
}

/** The editor's starting state: a new empty draft, the loaded workflow laid out, or nothing yet. */
export function initialDoc(
  shown: WorkflowShow | undefined,
  fresh: Fresh | null,
  gaps: IncompleteStep[],
  view: { direction: Direction; page: PageSpec | null; text: TerminalText }
): InitialDoc {
  if (fresh) {
    return { draft: emptyDraft(fresh.id), positions: {}, routes: {}, foldLen: null, issues: null }
  }
  if (!shown) {
    return { draft: null, positions: {}, routes: {}, foldLen: null, issues: null }
  }
  const draft = fromWorkflow(shown.workflow)
  const auto = pageLayout(draft, view.direction, view.page, () => ({}), {}, view.text)
  return {
    draft,
    positions: auto.positions,
    routes: pruneRoutes(auto.routes, edgeIds(draft)),
    foldLen: auto.maxLen,
    issues: gaps.length ? problems(draft, gaps) : null
  }
}
