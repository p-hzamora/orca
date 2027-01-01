/**
 * Alignment while dragging, as pure geometry: what to snap to and where the guide lines go.
 * Used for nodes (centre lines) and for edge segments and corners (other edges' segments and
 * node centre lines). Holding Alt places freely.
 */
export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Box = Point & Size
export type Lines = { x: number[]; y: number[] }

export const SNAP = 8
export type Guide = { axis: 'x' | 'y'; at: number }

/**
 * Moves a dragged box so its centre lines meet the nearest other centre line within SNAP px,
 * on each axis separately. Edges attach at centres, so an aligned pair draws a straight edge.
 */
export function snap(
  pos: Point,
  size: Size,
  others: Box[],
  opts: { alt: boolean }
): { pos: Point; guides: Guide[] } {
  if (opts.alt) {
    return { pos, guides: [] }
  }
  const out = { ...pos }
  const guides: Guide[] = []
  for (const axis of ['x', 'y'] as const) {
    const half = (axis === 'x' ? size.width : size.height) / 2
    const mine = pos[axis] + half
    let best: number | null = null
    for (const o of others) {
      const theirs = o[axis] + (axis === 'x' ? o.width : o.height) / 2
      if (
        Math.abs(theirs - mine) <= SNAP &&
        (best === null || Math.abs(theirs - mine) < Math.abs(best - mine))
      ) {
        best = theirs
      }
    }
    if (best !== null) {
      out[axis] = best - half
      guides.push({ axis, at: best })
    }
  }
  return { pos: out, guides }
}

/**
 * The lines something can align to: the x of every vertical segment and the y of every horizontal
 * one of the given polylines, and the centre lines of the given boxes (where edges attach).
 */
export function linesOf(polylines: Point[][], boxes: Box[] = []): Lines {
  const out: Lines = { x: [], y: [] }
  for (const line of polylines) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]]
      if (a.x === b.x && a.y !== b.y) {
        out.x.push(a.x)
      } else if (a.y === b.y && a.x !== b.x) {
        out.y.push(a.y)
      }
    }
  }
  for (const b of boxes) {
    out.x.push(b.x + b.width / 2)
    out.y.push(b.y + b.height / 2)
  }
  return out
}

/**
 * Moves a point onto the nearest line within SNAP px on each axis that is moving: one axis for a
 * segment slid across itself, both for a corner. Each snap shows a guide.
 */
export function snapPoint(
  p: Point,
  axes: ('x' | 'y')[],
  lines: Lines,
  opts: { alt: boolean }
): { pos: Point; guides: Guide[] } {
  const pos = { ...p }
  const guides: Guide[] = []
  if (opts.alt) {
    return { pos, guides }
  }
  for (const axis of axes) {
    let best: number | null = null
    for (const at of lines[axis]) {
      if (
        Math.abs(at - p[axis]) <= SNAP &&
        (best === null || Math.abs(at - p[axis]) < Math.abs(best - p[axis]))
      ) {
        best = at
      }
    }
    if (best !== null) {
      pos[axis] = best
      guides.push({ axis, at: best })
    }
  }
  return { pos, guides }
}
