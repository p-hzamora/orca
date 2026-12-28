/**
 * An edge that leaves and enters whichever sides of its nodes face each other, so nodes can
 * sit anywhere (compact, side by side, wrapped) and the lines still read. Orthogonal, like a
 * flowchart. A loop (an edge back to an earlier node) goes round the side, dashed.
 *
 * The user can shape a selected edge: drag an end round its node to pick the side it attaches
 * to, double-click the line to add a bend, drag a bend, and double-click it (or Delete) to
 * remove it. Those choices are a route (see route.ts); without one the edge routes itself.
 */
import {
  BaseEdge,
  useInternalNode,
  useReactFlow,
  useViewportStore,
  type EdgeProps
} from '@xyflow/react'
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { linesOf, RegisterLine, snapPoint, useAlign, type Lines } from '../align'
import { asLayout, box, OUT } from '../model/edge-geometry'
import { edgeLine } from '../model/edge-line'
import type { Point } from '../model/model'
import type { FloatingFlowEdge } from '../model/canvas-types'
import { nearestSide, orthogonal, STUB, type Route } from '../model/route'
import {
  insertAt,
  moveCorner,
  moveSegment,
  removeBend as without,
  workLine
} from '../model/route-edit'
import { FloatingEdgeHandles } from './FloatingEdgeHandles'
import { FloatingEdgeLabel } from './FloatingEdgeLabel'

export function FloatingEdge({
  id,
  source,
  target,
  markerEnd,
  selected,
  data
}: EdgeProps<FloatingFlowEdge>): React.JSX.Element | null {
  const t = useTranslate()
  const from = useInternalNode(source)
  const to = useInternalNode(target)
  const flow = useReactFlow()
  // Handles keep their size on screen at any zoom, so a zoomed-out line can still be grabbed.
  const zoom = useViewportStore((s) => s.transform[2])
  // Drags read the route as it is now, not as it was when the drag began.
  const live = useRef<Route>({})
  useEffect(() => {
    live.current = data?.route ?? {}
  })
  // Every edge tells the canvas the line it draws, so a dragged edge can align with it.
  const align = useAlign()
  if (!from || !to || !data) {
    return null
  }
  const a = box(from)
  const b = box(to)
  const route = data.route ?? {}
  const shape = edgeLine(a, b, data)
  const { line, path, start, end, sourceSide, targetSide, onStub } = shape
  // The bends a user can move or remove: every corner of the line as drawn, theirs or the
  // automatic route's, so an unwanted partition of an automatic line can go too. The stubs out of
  // each side stay.
  const kept = (p: Point) => !onStub(p, start, OUT[sourceSide]) && !onStub(p, end, OUT[targetSide])
  const corners = (pts: Point[]) => pts.slice(1, -1).filter(kept)
  const cornerAt = line
    .map((p, j) => ({ p, j }))
    .slice(1, -1)
    .filter(({ p }) => kept(p))
  const bends = cornerAt.map((c) => c.p)
  // Every segment long enough to grab slides across itself; the line moves, it gains no bends.
  const segments = line.slice(0, -1).flatMap((p, k) => {
    const q = line[k + 1]
    const vertical = p.x === q.x
    return Math.abs(q.x - p.x) + Math.abs(q.y - p.y) >= 28
      ? [{ k, vertical, mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } }]
      : []
  })
  const work = () => workLine(line, sourceSide, targetSide)
  const editing = data.editable && data.focused && selected
  // After an edit, every corner the line now takes becomes a bend the user can grab.
  const settle = (r: Route): Route => {
    const pts = r.points?.length
      ? corners(orthogonal(start, r.source ?? sourceSide, r.points, end, r.target ?? targetSide))
      : []
    return { ...r, points: pts }
  }
  const tidy = ({ points, ...r }: Route): Route | null =>
    r.source || r.target || points?.length ? { ...r, ...(points?.length ? { points } : {}) } : null
  // A double-click also selects the words under it; editing a line should not.
  const unselect = () => window.getSelection()?.removeAllRanges()

  const at = (e: { clientX: number; clientY: number }) =>
    flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
  const drag = (e: PointerEvent, move: (p: Point) => Route, drop?: (r: Route) => Route) => {
    if (e.button !== 0) {
      return
    }
    e.stopPropagation()
    e.preventDefault()
    data.onRouteStart()
    const onMove = (ev: globalThis.PointerEvent) => data.onRoute(tidy(move(at(ev))))
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      align.setGuides([])
      if (drop) {
        data.onRoute(tidy(drop(live.current)))
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }
  const dragEnd = (end: 'source' | 'target') => (e: PointerEvent) => {
    const node = asLayout(end === 'source' ? a : b)
    drag(e, (p) => ({ ...live.current, [end]: nearestSide(node, p) }))
  }
  // What a dragged part can align to: the other edges' segments and the nodes' centre lines.
  const targets = (): Lines =>
    linesOf(
      align.others(id),
      flow.getNodes().map((n) => ({
        ...n.position,
        width: n.measured?.width ?? 0,
        height: n.measured?.height ?? 0
      }))
    )
  const snapTo = (lines: Lines, axes: ('x' | 'y')[]) => (p: Point) => {
    const snapped = snapPoint(p, axes, lines, { alt: align.alt() })
    align.setGuides(snapped.guides)
    return snapped.pos
  }
  const dragBend = (i: number) => (e: PointerEvent) => {
    const base = work()
    const place = snapTo(targets(), ['x', 'y'])
    drag(
      e,
      (p) => ({
        ...live.current,
        points: moveCorner(base, cornerAt[i].j + 2, place(p)).slice(1, -1)
      }),
      settle
    )
  }
  const dragSegment = (k: number, vertical: boolean) => (e: PointerEvent) => {
    const base = work()
    const place = snapTo(targets(), [vertical ? 'x' : 'y'])
    drag(
      e,
      (p) => ({ ...live.current, points: moveSegment(base, k + 2, place(p)).slice(1, -1) }),
      settle
    )
  }
  const removeBend = (i: number) => {
    data.onRouteStart()
    const [ox, oy] = OUT[sourceSide]
    const [ix, iy] = OUT[targetSide]
    const from = { x: start.x + ox * STUB, y: start.y + oy * STUB }
    const to = { x: end.x + ix * STUB, y: end.y + iy * STUB }
    data.onRoute(tidy(settle({ ...route, points: without(from, bends, to, i) })))
  }
  const addBend = (e: MouseEvent) => {
    e.stopPropagation()
    unselect()
    data.onRouteStart()
    data.onRoute({ ...route, points: insertAt(line, bends, at(e)) })
  }
  const color =
    data.tone === 'yes'
      ? 'var(--status-success)'
      : data.tone === 'no'
        ? 'var(--destructive)'
        : 'var(--ring)'
  return (
    <>
      <RegisterLine id={id} line={line} />
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={18}
        style={{
          stroke: selected ? 'var(--callout-note)' : color,
          strokeWidth: selected ? 2 : 1.5,
          strokeDasharray: data.back ? '6 4' : undefined
        }}
      />
      {editing && (
        // A wide invisible stroke over the line: double-click it to add a bend there.
        <path
          d={path}
          className="nopan"
          fill="none"
          stroke="transparent"
          strokeWidth={18}
          style={{ pointerEvents: 'stroke' }}
          onDoubleClick={addBend}
        >
          <title>{t('planner.workflows.edge.addBend', 'Double-click to add a bend')}</title>
        </path>
      )}
      {(data.label || data.back) && (
        <FloatingEdgeLabel data={data} selected={!!selected} x={shape.labelX} y={shape.labelY} />
      )}
      {editing && (
        <FloatingEdgeHandles
          source={source}
          target={target}
          start={start}
          end={end}
          segments={segments}
          bends={bends}
          zoom={zoom}
          onEnd={dragEnd}
          onSegment={dragSegment}
          onBend={dragBend}
          onRemoveBend={(i) => (unselect(), removeBend(i))}
        />
      )}
    </>
  )
}
