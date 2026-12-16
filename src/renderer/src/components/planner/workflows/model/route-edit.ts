/** Reshaping a drawn line: adding, moving and removing its bends. Pure. */
import type { Point } from './model'
import { dist, same, STUB, toward, OUT, type Side } from './route'

/** Where a point falls on a line: the nearest point on it and how far along the line that is. */
function project(polyline: Point[], p: Point): { at: Point; along: number } {
  let best = { at: polyline[0] ?? { x: 0, y: 0 }, along: 0, gap: Infinity }
  let walked = 0
  for (let i = 1; i < polyline.length; i++) {
    const [a, b] = [polyline[i - 1], polyline[i]]
    const l = dist(a, b)
    const t = l
      ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (l * l)))
      : 0
    const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    const gap = dist(at, p)
    if (gap < best.gap) {
      best = { at, along: walked + l * t, gap }
    }
    walked += l
  }
  return { at: best.at, along: best.along }
}

/** The waypoints with a new bend where the line was clicked, in order along the line. */
export function insertAt(polyline: Point[], waypoints: Point[], click: Point): Point[] {
  const { at, along } = project(polyline, click)
  const index = waypoints.filter((w) => project(polyline, w).along <= along).length
  return [...waypoints.slice(0, index), at, ...waypoints.slice(index)]
}

/**
 * The bends without bend `i`. Dropping a corner alone would bring it straight back (the elbow to
 * the next bend turns the same way), so the line takes the other elbow instead; a notch or detour
 * that leaves behind folds away, and bends left in the middle of a straight run go too.
 * `from` and `to` are the ends of the stubs out of the source and into the target.
 */
export function removeBend(from: Point, bends: Point[], to: Point, i: number): Point[] {
  const all = [from, ...bends, to]
  const [a, b, c] = [all[i], all[i + 1], all[i + 2]]
  const rest = [...bends]
  if (a.x !== c.x && a.y !== c.y) {
    rest[i] = same(b, { x: a.x, y: c.y }) ? { x: c.x, y: a.y } : { x: a.x, y: c.y }
  } else {
    rest.splice(i, 1)
  }
  const pts = [from, ...rest, to]
  for (let j = 1; j < pts.length - 1;) {
    const [p, q, n] = [pts[j - 1], pts[j], pts[j + 1]]
    if (same(p, q) || (p.x === q.x && q.x === n.x) || (p.y === q.y && q.y === n.y)) {
      pts.splice(j, 1)
      j = Math.max(1, j - 1)
    } else {
      j++
    }
  }
  return pts.slice(1, -1)
}

/**
 * The line ready to be reshaped: its ends and the stubs out of each side stay put, and a movable
 * copy of each stub's end lets the first and last segments slide away with a jog at the stub.
 * `line[j]` (an inner point) is `work[j + 2]`; segment `k` (`line[k]` to `line[k + 1]`) starts at
 * `work[k + 2]`.
 */
export function workLine(line: Point[], startSide: Side, endSide: Side): Point[] {
  const [start, end] = [line[0], line.at(-1)!]
  const [o, i] = [OUT[startSide], OUT[endSide]]
  const s = { x: start.x + o.x * STUB, y: start.y + o.y * STUB }
  const e = { x: end.x + i.x * STUB, y: end.y + i.y * STUB }
  return [start, s, { ...s }, ...line.slice(1, -1).map((p) => ({ ...p })), { ...e }, e, end]
}

/**
 * Slide segment `i` of a work line (`work[i]` to `work[i + 1]`) across itself to the pointer: a
 * vertical segment moves sideways, a horizontal one up or down. Its neighbours stretch to follow,
 * so the line keeps its bends and gains none.
 */
export function moveSegment(work: Point[], i: number, p: Point): Point[] {
  const out = work.map((q) => ({ ...q }))
  const [a, b] = [out[i], out[i + 1]]
  if (a.x === b.x) {
    a.x = b.x = p.x
  } else {
    a.y = b.y = p.y
  }
  return out
}

/**
 * Move corner `j` of a work line to the pointer, dragging the segments on either side along so
 * every segment stays horizontal or vertical. A segment fixed at a node's stub cannot move, so the
 * corner only slides along it.
 */
export function moveCorner(work: Point[], j: number, p: Point): Point[] {
  const out = work.map((q) => ({ ...q }))
  const c = work[j]
  const fixed = (n: number) => n <= 1 || n >= work.length - 2
  let { x, y } = p
  for (const n of [j - 1, j + 1]) {
    const q = work[n]
    if (fixed(n) && !same(q, c)) {
      if (q.y === c.y) {
        y = q.y
      } else {
        x = q.x
      }
    }
  }
  out[j] = { x, y }
  for (const n of [j - 1, j + 1]) {
    const q = work[n]
    if (fixed(n) || same(q, c)) {
      continue
    }
    if (q.y === c.y) {
      out[n].y = y
    } else {
      out[n].x = x
    }
  }
  return out
}

/** The point `distance` back from the end of the line, or its start if the line is shorter. */
export function pointBack(polyline: Point[], distance: number): Point {
  let left = distance
  for (let i = polyline.length - 1; i > 0; i--) {
    const [b, a] = [polyline[i], polyline[i - 1]]
    const l = dist(a, b)
    if (left <= l) {
      return toward(b, a, left)
    }
    left -= l
  }
  return polyline[0] ?? { x: 0, y: 0 }
}

/** The point halfway along the line. */
export function midpoint(polyline: Point[]): Point {
  const total = polyline.slice(1).reduce((t, p, i) => t + dist(polyline[i], p), 0)
  return pointBack(polyline, total / 2)
}
