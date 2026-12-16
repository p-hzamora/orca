/**
 * Edge routes the user shapes by hand: which side of each node an edge attaches to, and the
 * bends it passes through. Like node positions, a route is the editor's business: it is kept per
 * workflow in the browser and never written to the workflow file. The geometry here is pure, so
 * the edge component only draws what it returns.
 */
import type { Box } from './layout'
import type { Point } from './model'

export type Side = 'top' | 'bottom' | 'left' | 'right'
/** An override per edge: unset fields keep the automatic choice. */
export type Route = { source?: Side; target?: Side; points?: Point[] }
/** By edge ID, `source->target`. */
export type Routes = Record<string, Route>

export const SIDES: Side[] = ['top', 'bottom', 'left', 'right']
/** How far a line runs straight out of a node before it may turn, so the arrowhead reads. */
export const STUB = 16

export const OUT: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
}
export const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y
export const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export const toward = (from: Point, to: Point, d: number): Point => {
  const l = dist(from, to)
  return l ? { x: from.x + ((to.x - from.x) * d) / l, y: from.y + ((to.y - from.y) * d) / l } : from
}

/** The middle of a side of a box: where an edge attaches. */
export function sidePoint(b: Box, side: Side): Point {
  switch (side) {
    case 'top':
      return { x: b.x + b.width / 2, y: b.y }
    case 'bottom':
      return { x: b.x + b.width / 2, y: b.y + b.height }
    case 'left':
      return { x: b.x, y: b.y + b.height / 2 }
    case 'right':
      return { x: b.x + b.width, y: b.y + b.height / 2 }
  }
}

/** The side of a box closest to a point, inside or out: where a dragged end lands. */
export function nearestSide(b: Box, p: Point): Side {
  const gaps: Record<Side, number> = {
    top: Math.abs(p.y - b.y),
    bottom: Math.abs(p.y - (b.y + b.height)),
    left: Math.abs(p.x - b.x),
    right: Math.abs(p.x - (b.x + b.width))
  }
  return SIDES.reduce((best, s) => (gaps[s] < gaps[best] ? s : best))
}

/**
 * Drop repeated points and points in the middle of a straight run, so a line shows only the
 * bends it really takes. A point where the line turns back on itself stays: it is a corner.
 */
export function simplify(points: Point[], keep: Point[] = []): Point[] {
  const out: Point[] = []
  for (const p of points) {
    if (out.length && same(out.at(-1)!, p)) {
      continue
    }
    if (out.length >= 2) {
      const a = out.at(-2)!
      const b = out.at(-1)!
      const straight = (a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y)
      const between = (b.x - a.x) * (p.x - b.x) + (b.y - a.y) * (p.y - b.y) > 0
      if (straight && between && !keep.some((k) => same(k, b))) {
        out.pop()
      }
    }
    out.push(p)
  }
  return out
}

/** The bends as drawn: each snapped onto the line out of the source or of the bend before it. */
export function snapBends(start: Point, startSide: Side, waypoints: Point[]): Point[] {
  const out = OUT[startSide]
  let prev = { x: start.x + out.x * STUB, y: start.y + out.y * STUB }
  return waypoints.map(
    (w) => (prev = { x: near(w.x, prev.x) ? prev.x : w.x, y: near(w.y, prev.y) ? prev.y : w.y })
  )
}

/**
 * A flowchart line from `start` to `end` through the waypoints, in horizontal and vertical
 * segments only: straight out of the source side, one elbow to each waypoint in turn (turning
 * across the way it was going), and straight into the target side.
 *
 * Lines a few pixels apart snap into one, so the route never draws a jog: a bend snaps onto the
 * line out of the source or of the bend before it, and the target's end slides a little along its
 * side to meet the last bend.
 */
export function orthogonal(
  start: Point,
  startSide: Side,
  waypoints: Point[],
  end: Point,
  endSide: Side,
  keepBends = false
): Point[] {
  const out = OUT[startSide]
  const into = OUT[endSide]
  const across = (side: Side): 'x' | 'y' => (OUT[side].x === 0 ? 'x' : 'y')
  const ws = snapBends(start, startSide, waypoints)
  const into0 = { x: end.x + into.x * STUB, y: end.y + into.y * STUB }
  const tail = ws.at(-1)
  if (tail) {
    // The last bend meets the line into the target, or the target's end slides to meet the bend.
    const k = across(endSide)
    if (near(tail[k], into0[k])) {
      end = { ...end, [k]: tail[k] }
    }
  }
  const k = across(startSide)
  if (!tail && near(end[k], start[k])) {
    start = { ...start, [k]: end[k] }
  }
  const pts: Point[] = [start, { x: start.x + out.x * STUB, y: start.y + out.y * STUB }]
  let horizontal = out.y === 0
  const elbow = (b: Point) => {
    const a = pts.at(-1)!
    if (a.x !== b.x && a.y !== b.y) {
      pts.push(horizontal ? { x: a.x, y: b.y } : { x: b.x, y: a.y })
    }
    const c = pts.at(-1)!
    if (c.x !== b.x || c.y !== b.y) {
      horizontal = c.y === b.y
    }
    pts.push(b)
  }
  for (const w of ws) {
    elbow(w)
  }
  elbow({ x: end.x + into.x * STUB, y: end.y + into.y * STUB })
  pts.push(end)
  // Kept bends stay on the line even when straight: a split the user made, to drag one half.
  return straighten(pts, keepBends ? ws : [])
}

/** How close two lines must be to snap into one. */
export const ALIGN = 6

const near = (a: number, b: number) => a !== b && Math.abs(a - b) < ALIGN
/**
 * A line without the slivers a router can leave: a spike that runs out and straight back goes,
 * and a segment shorter than ALIGN is closed up by shifting the segment before it (or, at the
 * start, the one after it) onto its far end. Ends never move. What remains has only bends a
 * user can see and grab.
 */
export function straighten(line: Point[], keep: Point[] = []): Point[] {
  const unspike = (pts: Point[]) => {
    const out = simplify(pts, keep)
    for (let j = 1; j < out.length - 1;) {
      const [a, b, c] = [out[j - 1], out[j], out[j + 1]]
      const straight = (a.x === b.x && b.x === c.x) || (a.y === b.y && b.y === c.y)
      const back = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) <= 0
      if (straight && (back || !keep.some((k) => same(k, b)))) {
        out.splice(j, 1)
      } else {
        j++
      }
    }
    return simplify(out, keep)
  }
  let pts = unspike(line)
  for (let guard = 0; guard < 32; guard++) {
    const last = pts.length - 1
    let fixed = false
    for (let k = 0; k < last && !fixed; k++) {
      const [a, b] = [pts[k], pts[k + 1]]
      const d = dist(a, b)
      if (!d || d >= ALIGN) {
        continue
      }
      // The tiny segment runs along `axis`; close it by moving a neighbour across that axis.
      const axis = a.y === b.y ? 'x' : 'y'
      const next = pts.map((p) => ({ ...p }))
      if (k - 1 >= 1) {
        next[k - 1][axis] = next[k][axis] = b[axis]
      } else if (k + 2 <= last - 1) {
        next[k + 1][axis] = next[k + 2][axis] = a[axis]
      } else {
        continue
      }
      pts = unspike(next)
      fixed = true
    }
    if (!fixed) {
      break
    }
  }
  return pts
}

/** The corners of a path made of M, L and Q commands (a zero-radius smooth-step path). */
export function pathPoints(svgPath: string): Point[] {
  const n = (svgPath.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number)
  const pts: Point[] = []
  for (let i = 0; i + 1 < n.length; i += 2) {
    pts.push({ x: n[i], y: n[i + 1] })
  }
  return simplify(pts)
}

/** An SVG path through the points with each corner rounded. */
export function roundedPath(points: Point[], radius: number): string {
  if (!points.length) {
    return ''
  }
  let d = `M${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]]
    const r = Math.min(radius, dist(a, b) / 2, dist(b, c) / 2)
    const p = toward(b, a, r)
    const q = toward(b, c, r)
    d += `L${p.x} ${p.y}Q${b.x} ${b.y} ${q.x} ${q.y}`
  }
  const last = points.at(-1)!
  return `${d}L${last.x} ${last.y}`
}

/** Only the routes of edges that still exist. */
export function pruneRoutes(routes: Routes, edgeIds: Iterable<string>): Routes {
  const keep = new Set(edgeIds)
  return Object.fromEntries(Object.entries(routes).filter(([id]) => keep.has(id)))
}

/** A route that overrides nothing. */
export function isEmpty(route: Route | undefined): boolean {
  return !route || (!route.source && !route.target && !route.points?.length)
}

const FORWARD: Record<'TB' | 'LR', [Side, Side]> = { TB: ['bottom', 'top'], LR: ['right', 'left'] }

/** The sides that face each other: along the axis where the boxes are farther apart. */
export function facingSides(a: Box, b: Box): [Side, Side] {
  const dx = b.x + b.width / 2 - (a.x + a.width / 2)
  const dy = b.y + b.height / 2 - (a.y + a.height / 2)
  // Compare the gaps between the boxes, not the centres, so wide nodes stacked closely
  // still connect top to bottom.
  const gapX = Math.abs(dx) - (a.width + b.width) / 2
  const gapY = Math.abs(dy) - (a.height + b.height) / 2
  if (gapX > gapY) {
    return dx > 0 ? ['right', 'left'] : ['left', 'right']
  }
  return dy > 0 ? ['bottom', 'top'] : ['top', 'bottom']
}

/**
 * The sides an automatic edge uses. A loop leaves and re-enters on the outer side. Otherwise an
 * edge whose target lies wholly ahead runs with the flow, and any other faces its target. A flow
 * end (Start, End, or a frame's entry or exit) always takes the flow's side: a line leaves it
 * forward and enters it from behind, so it never runs back through the frame it belongs to.
 * A `free` edge (to a Start or End the user placed) always faces its other node, whichever side.
 */
export function autoSides(
  a: Box,
  b: Box,
  direction: 'TB' | 'LR',
  o: { back?: boolean; sourceEnd?: boolean; targetEnd?: boolean; free?: boolean }
): [Side, Side] {
  if (o.back) {
    return direction === 'TB' ? ['right', 'right'] : ['bottom', 'bottom']
  }
  const [fwd, bwd] = FORWARD[direction]
  const ahead = direction === 'TB' ? b.y >= a.y + a.height : b.x >= a.x + a.width
  const [s, t] = ahead && !o.free ? [fwd, bwd] : facingSides(a, b)
  return [o.sourceEnd ? fwd : s, o.targetEnd ? bwd : t]
}
