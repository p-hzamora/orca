import type { NodeKind } from '../../../../../../shared/planner/planner-types'
import { backEdges, type Direction, type Draft, type Point } from './model'

/** What layout reads of a draft: node ids and kinds, and the edges. */
export type Graph = { nodes: { id: string; kind: NodeKind | 'terminal' }[]; edges: Draft['edges'] }

export type Size = { width: number; height: number }
export type Box = Point & Size

export const LAYER_GAP = 40
export const LABEL_ROOM: Record<Direction, number> = { TB: 28, LR: 56 }
export const NODE_GAP = 32
/** The gap between the flow and the Start and End terminators the canvas draws beyond it. */
export const TERMINAL_ROOM = 40

/** One rank of the layered layout, in flow order. */
export type Layer = {
  /** The rank's nodes, in their order across the flow. */
  ids: string[]
  /** Where the layer starts along the flow. */
  at: number
  /** How thick the layer is along the flow: its biggest node. */
  thick: number
  /** A branch label lands on one of its nodes, so the gap before it is wider. */
  labelled: boolean
}

/** Which way Start, End, ENTRY and EXIT write their text: vertical stands the pill up. */
export type TerminalText = 'horizontal' | 'vertical'

/** Start and End as drawn: today's pill, or the same pill stood up for vertical text. */
export function terminalSize(text: TerminalText): Size {
  const across = defaultSize('terminal')
  return text === 'vertical' ? { width: across.height, height: 72 } : across
}

export function defaultSize(kind: NodeKind | 'terminal'): Size {
  return (
    {
      decision: { width: 192, height: 104 },
      approval: { width: 192, height: 52 },
      workflow: { width: 192, height: 60 },
      terminal: { width: 96, height: 32 }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: indexing the size table by kind; unknown kinds fall back to a step.
    }[kind as string] ?? { width: 176, height: 52 }
  )
}

export function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

/**
 * Layered layout from real node sizes. Layers follow the longest path (loops excluded); a layer
 * is as thick as its biggest node, and the gap before a layer grows when a branch label lands
 * there. Nodes in a layer are ordered by their predecessors' positions to cut crossings.
 */
export function layout(
  draft: Graph,
  direction: Direction = 'TB',
  sizes: Record<string, Size> = {}
): Record<string, Point> {
  return layers(draft, direction, sizes).positions
}

/** The layout and the layers it is made of, for arrangements built from the same ranks. */
export function layers(
  draft: Graph,
  direction: Direction = 'TB',
  sizes: Record<string, Size> = {}
): { layers: Layer[]; positions: Record<string, Point> } {
  const tb = direction === 'TB'
  const size = (id: string, kind: NodeKind | 'terminal') => sizes[id] ?? defaultSize(kind)
  const main = (s: Size) => (tb ? s.height : s.width)
  const cross = (s: Size) => (tb ? s.width : s.height)

  const back = backEdges(draft)
  const forward = draft.edges.filter((e) => !back.has(`${e.source}->${e.target}`))
  const incoming = new Map<string, string[]>(draft.nodes.map((n) => [n.id, []]))
  for (const e of forward) {
    incoming.get(e.target)?.push(e.source)
  }
  const rank: Record<string, number> = {}
  const visit = (id: string, seen: Set<string>): number => {
    if (id in rank) {
      return rank[id]
    }
    if (seen.has(id)) {
      return 0
    } // a cycle; validation reports it
    seen.add(id)
    return (rank[id] = Math.max(-1, ...(incoming.get(id) ?? []).map((s) => visit(s, seen))) + 1)
  }
  draft.nodes.forEach((n) => visit(n.id, new Set()))

  const ranks: (typeof draft.nodes)[] = []
  for (const n of draft.nodes) {
    ;(ranks[rank[n.id]] ??= []).push(n)
  }
  const labelled = new Set(forward.filter((e) => e.label).map((e) => e.target))

  const centre: Record<string, number> = {} // cross-axis centre
  const positions: Record<string, Point> = {}
  const out: Layer[] = []
  let at = 0
  for (const [r, layer] of ranks.entries()) {
    if (!layer) {
      continue
    }
    const hasLabel = layer.some((n) => labelled.has(n.id))
    if (r > 0) {
      at += LAYER_GAP + (hasLabel ? LABEL_ROOM[direction] : 0)
    }
    const order = layer
      .map((n, i) => {
        const preds = (incoming.get(n.id) ?? []).filter((s) => s in centre)
        return {
          n,
          i,
          key: preds.length ? preds.reduce((t, s) => t + centre[s], 0) / preds.length : null
        }
      })
      .sort((a, b) => (a.key ?? a.i) - (b.key ?? b.i) || a.i - b.i)
    const total =
      order.reduce((t, { n }) => t + cross(size(n.id, n.kind)), 0) + NODE_GAP * (order.length - 1)
    // Centre the layer under its predecessors, or on the axis when it has none.
    const keys = order.map((o) => o.key).filter((k): k is number => k !== null)
    let c = (keys.length ? keys.reduce((t, k) => t + k, 0) / keys.length : 0) - total / 2
    const thick = Math.max(...layer.map((n) => main(size(n.id, n.kind))))
    out.push({ ids: order.map(({ n }) => n.id), at, thick, labelled: hasLabel })
    for (const { n } of order) {
      const s = size(n.id, n.kind)
      centre[n.id] = c + cross(s) / 2
      const m = at + (thick - main(s)) / 2
      positions[n.id] = tb ? { x: c, y: m } : { x: m, y: c }
      c += cross(s) + NODE_GAP
    }
    at += thick
  }
  // Shift into positive space.
  const minX = Math.min(0, ...Object.values(positions).map((p) => p.x))
  const minY = Math.min(0, ...Object.values(positions).map((p) => p.y))
  for (const p of Object.values(positions)) {
    p.x -= minX
    p.y -= minY
  }
  return { layers: out, positions }
}
