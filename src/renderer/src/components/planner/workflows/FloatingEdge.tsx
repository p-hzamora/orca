/* oxlint-disable typescript/consistent-type-assertions -- SAFETY: React Flow's Position and route Side are the same four strings. */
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
  EdgeLabelRenderer,
  getSmoothStepPath,
  useInternalNode,
  useReactFlow,
  useViewportStore,
  type Edge,
  type EdgeProps,
  type Position
} from '@xyflow/react'
import { Check, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { linesOf, snapPoint, useAlign, type Lines } from './align'
import { cn } from '@/lib/class-names'
import { asLayout, box, OUT, point, same } from './edge-geometry'
import type { Direction, Point } from './model'
import {
  autoSides,
  nearestSide,
  orthogonal,
  pathPoints,
  roundedPath,
  straighten,
  STUB,
  type Route,
  type Side
} from './route'
import {
  insertAt,
  midpoint,
  moveCorner,
  moveSegment,
  pointBack,
  removeBend as without,
  workLine
} from './route-edit'

export type FloatingEdgeData = {
  label: string | null
  tone: 'yes' | 'no' | 'plain'
  back: boolean
  /** The source is Start or a frame's entry or exit: the line leaves it with the flow. */
  sourceEnd?: boolean
  /** The target is End or a frame's entry or exit: the line enters it from behind. */
  targetEnd?: boolean
  /** An end is a Start or End the user placed: the line faces it from any side. */
  free?: boolean
  when: string
  direction: Direction
  onSelect: () => void
  /** False for the Start and End lines, which the editor draws on its own. */
  editable: boolean
  /** The only edge picked, so its handles show. */
  focused: boolean
  route?: Route
  /** A new route, or null to route automatically again. */
  onRoute: (route: Route | null) => void
  /** Before a drag changes the route, so the whole drag undoes in one step. */
  onRouteStart: () => void
}
export type FloatingFlowEdge = Edge<FloatingEdgeData, 'floating'>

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
  live.current = data?.route ?? {}
  // Every edge tells the canvas the line it draws, so a dragged edge can align with it.
  const align = useAlign()
  const drawn = useRef<Point[] | null>(null)
  useEffect(() => align.register(id, drawn.current), [align, id, data, from, to])
  useEffect(() => () => align.register(id, null), [id, align])
  if (!from || !to || !data) {
    return null
  }
  const a = box(from)
  const b = box(to)
  const route = data.route ?? {}
  // A loop leaves and re-enters on the outer side, so it does not run back through the flow.
  const [autoSource, autoTarget] = autoSides(asLayout(a), asLayout(b), data.direction, {
    back: data.back,
    sourceEnd: data.sourceEnd,
    targetEnd: data.targetEnd,
    free: data.free
  })
  const sourceSide = (route.source ?? autoSource) as Position
  const targetSide = (route.target ?? autoTarget) as Position
  const [sourceX, sourceY] = point(a, sourceSide)
  const [targetX, targetY] = point(b, targetSide)
  // A branch bends just after its gate and carries its label on the last stretch, right before
  // the target, in the room the layout leaves there: labels never sit on nodes or on the bends.
  const branch = !!data.label && !data.back
  const [ox, oy] = OUT[sourceSide]
  const [ix, iy] = OUT[targetSide]
  const step = {
    sourceX,
    sourceY,
    sourcePosition: sourceSide,
    targetX,
    targetY,
    targetPosition: targetSide,
    offset: data.back ? 36 : 18,
    ...(branch && (ox ? { centerX: sourceX + ox * 16 } : { centerY: sourceY + oy * 16 }))
  }
  const start = { x: sourceX, y: sourceY }
  const end = { x: targetX, y: targetY }
  // The short straight run out of a side (16 px for a shaped line, up to 36 for an automatic
  // one) is part of attaching to that side, not a bend the user would move.
  const onStub = (p: Point, o: Point, [dx, dy]: number[]) => {
    const k = (p.x - o.x) * dx + (p.y - o.y) * dy
    return k > 0 && k <= 2 * STUB + 4 && same(p, { x: o.x + dx * k, y: o.y + dy * k })
  }
  const manual = !!route.points?.length
  // The line as drawn, corner by corner: through the user's bends, or the automatic route.
  const line = manual
    ? orthogonal(start, sourceSide as Side, route.points!, end, targetSide as Side, true)
    : straighten(pathPoints(getSmoothStepPath({ ...step, borderRadius: 0 })[0]))
  let path: string, labelX: number, labelY: number
  if (manual) {
    path = roundedPath(line, 10)
    const at = branch ? pointBack(line, ix ? 44 : 24) : midpoint(line)
    ;[labelX, labelY] = [at.x, at.y]
  } else {
    // Drawn from the straightened corners, so an automatic route shows no sliver jogs either.
    path = roundedPath(line, 10)
    const [, midX, midY] = getSmoothStepPath({ ...step, borderRadius: 10 })
    ;[labelX, labelY] = branch ? [targetX + ix * 44, targetY + iy * 24] : [midX, midY]
  }
  drawn.current = line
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
  const work = () => workLine(line, sourceSide as Side, targetSide as Side)
  const editing = data.editable && data.focused && selected
  // After an edit, every corner the line now takes becomes a bend the user can grab.
  const settle = (r: Route): Route => {
    const pts = r.points?.length
      ? corners(
          orthogonal(
            start,
            (r.source ?? sourceSide) as Side,
            r.points,
            end,
            (r.target ?? targetSide) as Side
          )
        )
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
    const from = { x: sourceX + ox * STUB, y: sourceY + oy * STUB }
    const to = { x: targetX + ix * STUB, y: targetY + iy * STUB }
    data.onRoute(tidy(settle({ ...route, points: without(from, bends, to, i) })))
  }
  const addBend = (e: MouseEvent) => {
    e.stopPropagation()
    unselect()
    data.onRouteStart()
    data.onRoute({ ...route, points: insertAt(line, bends, at(e)) })
  }
  const onBendKey = (i: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') {
      return
    }
    // Only the bend goes: React Flow must not delete the selected edge as well.
    e.stopPropagation()
    e.preventDefault()
    removeBend(i)
  }

  const loopText = t('planner.workflows.edge.loop', 'loop')
  const color =
    data.tone === 'yes'
      ? 'var(--status-success)'
      : data.tone === 'no'
        ? 'var(--destructive)'
        : 'var(--ring)'
  const grip = (x: number, y: number) => ({
    transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${1 / zoom})`
  })
  const handle =
    'nodrag nopan pointer-events-auto absolute border-2 border-callout-note bg-card shadow-xs focus-visible:outline-2 focus-visible:outline-callout-note'
  return (
    <>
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
        <EdgeLabelRenderer>
          <button
            type="button"
            title={data.when ? `${data.label}: ${data.when}` : (data.label ?? loopText)}
            onClick={data.onSelect}
            className={cn(
              'nodrag nopan pointer-events-auto absolute flex items-center gap-1 rounded-full border bg-card py-0.5 pr-2 pl-1 font-mono text-[11px] shadow-xs',
              data.tone === 'yes' && 'border-status-success/50 text-status-success',
              data.tone === 'no' && 'border-destructive/50 text-destructive',
              data.tone === 'plain' && 'border-callout-important/50 text-callout-important',
              selected && 'ring-2 ring-callout-note'
            )}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            <span
              className={cn(
                'grid size-4 place-items-center rounded-full [&>svg]:size-2.5',
                data.tone === 'yes' && 'bg-status-success/20',
                data.tone === 'no' && 'bg-destructive/20',
                data.tone === 'plain' && 'bg-callout-important/20'
              )}
            >
              {data.back ? (
                <RotateCcw />
              ) : data.tone === 'yes' ? (
                <Check />
              ) : data.tone === 'no' ? (
                <X />
              ) : null}
            </span>
            {data.label ?? loopText}
            {data.when && (
              <span
                className="size-1 rounded-full bg-current opacity-60"
                aria-label={t('planner.workflows.edge.hasMeaning', 'has a meaning')}
              />
            )}
          </button>
        </EdgeLabelRenderer>
      )}
      {editing && (
        <EdgeLabelRenderer>
          {(['source', 'target'] as const).map((end) => {
            const [x, y] = end === 'source' ? [sourceX, sourceY] : [targetX, targetY]
            return (
              <button
                key={end}
                type="button"
                aria-label={t(
                  'planner.workflows.edge.pickSide',
                  'Drag to pick the side of {{value0}} this edge attaches to',
                  { value0: end === 'source' ? source : target }
                )}
                title={t(
                  'planner.workflows.edge.pickSideTitle',
                  'Drag round the node to pick a side'
                )}
                className={cn(
                  handle,
                  'size-3 cursor-grab touch-none rounded-full active:cursor-grabbing'
                )}
                style={grip(x, y)}
                onPointerDown={dragEnd(end)}
              />
            )
          })}
          {segments.map(({ k, vertical, mid }) => {
            const way = vertical
              ? t('planner.workflows.edge.leftRight', 'left or right')
              : t('planner.workflows.edge.upDown', 'up or down')
            return (
              <button
                key={`s${k}`}
                type="button"
                aria-label={t(
                  'planner.workflows.edge.segment',
                  'Segment {{value0}}: drag to move it {{value1}}',
                  { value0: k + 1, value1: way }
                )}
                title={t(
                  'planner.workflows.edge.segmentTitle',
                  'Drag to move this part of the line {{value0}}',
                  { value0: way }
                )}
                className={cn(
                  handle,
                  // Filled, so a grip reads as part of the line rather than a gap in it.
                  'touch-none rounded-full bg-callout-note',
                  vertical ? 'h-4 w-1.5 cursor-ew-resize' : 'h-1.5 w-4 cursor-ns-resize'
                )}
                style={grip(mid.x, mid.y)}
                onPointerDown={dragSegment(k, vertical)}
              />
            )
          })}
          {bends.map((p, i) => (
            <button
              // oxlint-disable-next-line react-doctor/no-array-index-as-key -- SAFETY: a bend is its position in the line; its drag handlers read the index
              key={i}
              type="button"
              aria-label={t(
                'planner.workflows.edge.bend',
                'Bend {{value0}}: drag to move, double-click or Delete to remove',
                { value0: i + 1 }
              )}
              title={t(
                'planner.workflows.edge.bendTitle',
                'Drag to move · double-click or Delete to remove'
              )}
              className={cn(handle, 'size-2.5 cursor-move touch-none rounded-[2px]')}
              style={grip(p.x, p.y)}
              onPointerDown={dragBend(i)}
              onDoubleClick={(e) => (e.stopPropagation(), unselect(), removeBend(i))}
              onKeyDown={onBendKey(i)}
            />
          ))}
        </EdgeLabelRenderer>
      )}
    </>
  )
}
