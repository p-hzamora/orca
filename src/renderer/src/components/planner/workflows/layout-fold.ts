import {
  defaultSize,
  layers,
  LABEL_ROOM,
  type Box,
  type Graph,
  type Layer,
  type Size
} from './layout'
import { backEdges, type Direction, type Point } from './model'
import type { Routes } from './route'

// ---------------------------------------------------------------------------------------------
// Folding: the layers cut into bands no longer than a band length and placed side by side, so a
// long flow fills a page instead of running down (or across) it in one thin strip. Vertical flows
// fold into columns, horizontal ones into rows; every band reads in the flow's direction.

/** Room between two bands: wide enough for the line that carries the flow on to the next band. */
export const BAND_GAP = 96
/** Room beside the last band for loops, which leave and re-enter on the outer side. */
export const LOOP_ROOM = 48
/** How far past a band (or before one) the line to the next band runs across. */
const CORRIDOR = 40

export type Folded = { positions: Record<string, Point>; size: Size; bands: string[][] }

/** Room a band needs before its first layer: the branch label that lands on it. */
const lead = (ls: Layer[], i: number, direction: Direction) =>
  i > 0 && ls[i].labelled ? LABEL_ROOM[direction] : 0
const span = (ls: Layer[], i: number, j: number, direction: Direction) =>
  lead(ls, i, direction) + ls[j].at + ls[j].thick - ls[i].at

/**
 * One level laid out in bands of whole layers, none longer than `maxLen` along the flow (a layer
 * longer than that takes a band alone), as few bands as that allows and as even as can be.
 * `endRoom` is kept free before the first layer and after the longest band (for Start and End).
 * Without a band length it is `layout()`, in one band.
 */
export function foldedLayout(
  graph: Graph,
  direction: Direction,
  sizes: Record<string, Size>,
  maxLen: number | null,
  endRoom = 0
): Folded {
  const ranked = layers(graph, direction, sizes)
  const n = ranked.layers.length
  if (!n) {
    return { positions: {}, size: { width: 0, height: 0 }, bands: [] }
  }
  if (maxLen === null) {
    const size = boundsOf(graph, ranked.positions, sizes)
    const tb = direction === 'TB'
    return {
      positions: ranked.positions,
      bands: [ranked.layers.flatMap((l) => l.ids)],
      size: tb
        ? { width: size.width, height: size.height + 2 * endRoom }
        : { width: size.width + 2 * endRoom, height: size.height }
    }
  }
  // As many bands as greedy packing needs, then the most even split into that many.
  let k = 0
  for (let i = 0; i < n; k++) {
    let j = i
    while (j + 1 < n && span(ranked.layers, i, j + 1, direction) <= maxLen) {
      j++
    }
    i = j + 1
  }
  return arrange(graph, direction, sizes, ranked, partition(ranked.layers, k, direction), endRoom)
}

function boundsOf(
  graph: Graph,
  positions: Record<string, Point>,
  sizes: Record<string, Size>
): Size {
  const kind = Object.fromEntries(graph.nodes.map((n) => [n.id, n.kind]))
  const boxes = graph.nodes.map((n) => ({
    ...positions[n.id],
    ...(sizes[n.id] ?? defaultSize(kind[n.id]))
  }))
  return {
    width: Math.max(...boxes.map((b) => b.x + b.width)) - Math.min(0, ...boxes.map((b) => b.x)),
    height: Math.max(...boxes.map((b) => b.y + b.height)) - Math.min(0, ...boxes.map((b) => b.y))
  }
}

/** Split the layers into `k` runs whose longest is as short as it can be; the length of each run. */
function partition(ls: Layer[], k: number, direction: Direction): number[] {
  const n = ls.length
  // cost[b][j]: the longest band when the first j layers make b bands; cut[b][j]: where the last starts.
  const cost = Array.from({ length: k + 1 }, () =>
    Array.from<number>({ length: n + 1 }).fill(Infinity)
  )
  const cut = Array.from({ length: k + 1 }, () => Array.from<number>({ length: n + 1 }).fill(0))
  cost[0][0] = 0
  for (let b = 1; b <= k; b++) {
    for (let j = b; j <= n; j++) {
      for (let i = b - 1; i < j; i++) {
        const c = Math.max(cost[b - 1][i], span(ls, i, j - 1, direction))
        if (c < cost[b][j]) {
          cost[b][j] = c
          cut[b][j] = i
        }
      }
    }
  }
  const lengths: number[] = []
  for (let b = k, j = n; b > 0; b--) {
    const i = cut[b][j]
    lengths.unshift(j - i)
    j = i
  }
  return lengths
}

/** Place the bands (given as layer counts) side by side, each starting at the top (or left). */
function arrange(
  graph: Graph,
  direction: Direction,
  sizes: Record<string, Size>,
  ranked: ReturnType<typeof layers>,
  counts: number[],
  endRoom: number
): Folded {
  const tb = direction === 'TB'
  const kind = Object.fromEntries(graph.nodes.map((n) => [n.id, n.kind]))
  const size = (id: string) => sizes[id] ?? defaultSize(kind[id])
  const mainOf = (p: Point) => (tb ? p.y : p.x)
  const crossOf = (p: Point) => (tb ? p.x : p.y)
  const cross = (s: Size) => (tb ? s.width : s.height)

  const positions: Record<string, Point> = {}
  const bands: string[][] = []
  let first = 0
  let offset = 0 // where the next band starts across the flow
  let longest = 0
  for (const count of counts) {
    const ls = ranked.layers.slice(first, first + count)
    const ids = ls.flatMap((l) => l.ids)
    const lo = Math.min(...ids.map((id) => crossOf(ranked.positions[id])))
    const hi = Math.max(...ids.map((id) => crossOf(ranked.positions[id]) + cross(size(id))))
    const start = endRoom + lead(ranked.layers, first, direction) - ls[0].at
    for (const id of ids) {
      const m = mainOf(ranked.positions[id]) + start
      const c = crossOf(ranked.positions[id]) - lo + offset
      positions[id] = tb ? { x: c, y: m } : { x: m, y: c }
    }
    longest = Math.max(longest, span(ranked.layers, first, first + count - 1, direction))
    bands.push(ids)
    offset += hi - lo + BAND_GAP
    first += count
  }
  const across = offset - BAND_GAP + (counts.length > 1 && backEdges(graph).size ? LOOP_ROOM : 0)
  const along = longest + 2 * endRoom
  return {
    positions,
    bands,
    size: tb ? { width: across, height: along } : { width: along, height: across }
  }
}

/**
 * Routes for the edges that carry the flow on from one band to a later one: out of the source in
 * the flow's direction, past the end of its band, along the gap after that band, and into the
 * target from before the next band's start, so the line never runs back through the nodes.
 * A target deeper in its band is entered from the side facing the gap. Loops keep their own way.
 */
export function bandRoutes(
  graph: Graph,
  positions: Record<string, Point>,
  bands: string[][],
  direction: Direction,
  sizes: Record<string, Size> = {}
): Routes {
  const tb = direction === 'TB'
  const kind = Object.fromEntries(graph.nodes.map((n) => [n.id, n.kind]))
  const box = (id: string): Box => ({ ...positions[id], ...(sizes[id] ?? defaultSize(kind[id])) })
  // Along the flow (main) and across it (cross), whichever way it runs.
  const m = (b: Box) =>
    tb
      ? { lo: b.y, hi: b.y + b.height, mid: b.y + b.height / 2 }
      : { lo: b.x, hi: b.x + b.width, mid: b.x + b.width / 2 }
  const c = (b: Box) =>
    tb
      ? { lo: b.x, hi: b.x + b.width, mid: b.x + b.width / 2 }
      : { lo: b.y, hi: b.y + b.height, mid: b.y + b.height / 2 }
  const pt = (main: number, cross: number): Point =>
    tb ? { x: cross, y: main } : { x: main, y: cross }
  const bandOf: Record<string, number> = {}
  bands.forEach((ids, k) => ids.forEach((id) => (bandOf[id] = k)))
  const extent = bands.map((ids) => {
    const bs = ids.filter((id) => positions[id]).map(box)
    return {
      start: Math.min(...bs.map((b) => m(b).lo)),
      end: Math.max(...bs.map((b) => m(b).hi)),
      lo: Math.min(...bs.map((b) => c(b).lo)),
      hi: Math.max(...bs.map((b) => c(b).hi))
    }
  })
  const back = backEdges(graph)
  const routes: Routes = {}
  for (const e of graph.edges) {
    const id = `${e.source}->${e.target}`
    const [from, to] = [bandOf[e.source], bandOf[e.target]]
    if (
      back.has(id) ||
      from === undefined ||
      to === undefined ||
      to <= from ||
      !positions[e.source] ||
      !positions[e.target]
    ) {
      continue
    }
    const s = box(e.source)
    const t = box(e.target)
    const gap = (extent[from].hi + extent[from + 1].lo) / 2
    const out = extent[from].end + CORRIDOR
    const first = m(t).lo <= extent[to].start + 1e-6
    routes[id] = first
      ? {
          source: tb ? 'bottom' : 'right',
          target: tb ? 'top' : 'left',
          points: [
            pt(out, c(s).mid),
            pt(out, gap),
            pt(m(t).lo - CORRIDOR, gap),
            pt(m(t).lo - CORRIDOR, c(t).mid)
          ]
        }
      : {
          source: tb ? 'bottom' : 'right',
          target: tb ? 'left' : 'top',
          points: [pt(out, c(s).mid), pt(out, gap), pt(m(t).mid, gap)]
        }
  }
  return routes
}
