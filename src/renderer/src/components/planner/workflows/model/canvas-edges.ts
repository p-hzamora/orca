import { MarkerType } from '@xyflow/react'
import { isEnd, isTerminal } from './canvas-places'
import {
  backEdges,
  END,
  START,
  terminalEdgeId,
  type Direction,
  type Draft,
  type Point
} from './model'
import { tone } from '../../domain/route-tone'
import type { Route, Routes } from './route'
import { portId, type GroupLayout } from './subflow-group'
import type { FloatingFlowEdge } from './canvas-types'

type EdgeArgs = {
  draft: Draft
  selected: string | null
  direction: Direction
  onSelect: (id: string | null) => void
  ends: { starts: string[]; ends: string[] }
  routes: Routes
  onRoute: (edgeId: string, route: Route | null) => void
  onBeforeRoute: () => void
  groups: Record<string, GroupLayout>
  positions: Record<string, Point>
  group: Set<string>
}

/** Every line the canvas draws: Start and End's, the inner workflows' and the workflow's own. */
export function buildEdges(a: EdgeArgs): FloatingFlowEdge[] {
  const { draft, selected, direction, onSelect, ends, routes, onRoute, onBeforeRoute } = a
  const { groups, positions, group } = a
  const inGroup = (id: string): boolean => group.size > 1 && group.has(id)
  const back = backEdges(draft)
  const placed = (id: string) => isTerminal(id) && !!positions[id]
  const plain = (source: string, target: string): FloatingFlowEdge => ({
    id: `${source}->${target}`,
    type: 'floating',
    source,
    target,
    selectable: false,
    deletable: false,
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: 'var(--ring)' },
    data: {
      label: null,
      tone: 'plain',
      back: false,
      // A Start or End the user dragged no longer sits in the flow's line: its edge faces it.
      sourceEnd: isEnd(source) && !placed(source),
      targetEnd: isEnd(target) && !placed(target),
      free: placed(source) || placed(target),
      when: '',
      direction,
      onSelect: () => {},
      editable: false,
      focused: false,
      onRoute: () => {},
      onRouteStart: () => {}
    }
  })
  // An edge into an expanded group meets its entry port; one out of it leaves from its exit.
  const into = (id: string) => (groups[id] ? portId(id, 'in') : id)
  const outOf = (id: string) => (groups[id] ? portId(id, 'out') : id)
  // Start and End's lines can be picked and shaped like any other: their routes are kept by the
  // node they meet (not its frame's port), so expanding a sub-workflow keeps them.
  const shaped = (edge: FloatingFlowEdge, id: string): FloatingFlowEdge => ({
    ...edge,
    id,
    selectable: true,
    selected: id === selected,
    data: {
      ...edge.data!,
      onSelect: () => onSelect(id),
      editable: true,
      focused: id === selected,
      route: routes[id],
      onRoute: (r) => onRoute(id, r),
      onRouteStart: onBeforeRoute
    }
  })
  const terminalEdges = draft.nodes.length
    ? [
        ...ends.starts.map((id) => shaped(plain(START, into(id)), terminalEdgeId(START, id))),
        ...ends.ends.map((id) => shaped(plain(outOf(id), END), terminalEdgeId(id, END)))
      ]
    : []
  // Where each frame's own origin lies on the canvas, for the routes its level carries.
  const origin: Record<string, Point> = {}
  for (const [id, g] of Object.entries(groups)) {
    origin[id] = positions[id] ?? { x: 0, y: 0 }
    for (const c of g.children) {
      if (c.type === 'group') {
        origin[c.id] = {
          x: origin[c.parent].x + c.position.x,
          y: origin[c.parent].y + c.position.y
        }
      }
    }
  }
  const absolute = (e: { id: string; route?: Route }): Route | undefined => {
    if (!e.route) {
      return undefined
    }
    const o = origin[e.id.slice(0, e.id.indexOf(':'))] ?? { x: 0, y: 0 }
    return { ...e.route, points: e.route.points?.map((p) => ({ x: p.x + o.x, y: p.y + o.y })) }
  }
  // Inside a group: the inner workflow's edges, as the CLI drew them; shown, never edited.
  const innerEdges = Object.values(groups).flatMap((g) =>
    g.edges.map((e): FloatingFlowEdge => {
      const t = tone(e.label)
      return {
        ...plain(e.source, e.target),
        id: e.id,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color:
            t === 'yes'
              ? 'var(--status-success)'
              : t === 'no'
                ? 'var(--destructive)'
                : 'var(--ring)'
        },
        data: {
          ...plain(e.source, e.target).data!,
          label: e.label,
          tone: t,
          back: e.back,
          route: absolute(e)
        }
      }
    })
  )
  return [
    ...terminalEdges,
    ...innerEdges,
    ...draft.edges.map((e): FloatingFlowEdge => {
      const id = `${e.source}->${e.target}`
      const from = draft.nodes.find((n) => n.id === e.source)
      // An unlabelled approval edge is its approved path.
      const label =
        e.label ??
        (from?.kind === 'approval' && draft.edges.some((x) => x.source === e.source && x.label)
          ? 'approved'
          : null)
      const t = tone(label)
      return {
        id,
        type: 'floating',
        source: outOf(e.source),
        target: into(e.target),
        selected: id === selected || (inGroup(e.source) && inGroup(e.target)),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color:
            t === 'yes'
              ? 'var(--status-success)'
              : t === 'no'
                ? 'var(--destructive)'
                : 'var(--ring)'
        },
        data: {
          label,
          tone: t,
          back: back.has(id),
          sourceEnd: isEnd(outOf(e.source)),
          targetEnd: isEnd(into(e.target)),
          when: (label && from?.when[label]) || '',
          direction,
          onSelect: () => onSelect(id),
          editable: true,
          focused: id === selected,
          route: routes[id],
          onRoute: (r) => onRoute(id, r),
          onRouteStart: onBeforeRoute
        }
      }
    })
  ]
}
