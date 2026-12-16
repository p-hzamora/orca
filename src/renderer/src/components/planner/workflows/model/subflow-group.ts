/** The geometry of an expanded sub-workflow: each group is laid out from the inside out, so its size is known before the level around it is laid out. */
import { defaultSize, type Size, type TerminalText } from './layout'
import { bandRoutes, foldedLayout } from './layout-fold'
import {
  backEdges,
  terminals,
  type Direction,
  type DraftEdge,
  type DraftNode,
  type Point
} from './model'
import type { Route } from './route'
import { level, type Expansion, type LevelItem } from './subflow'

// ---------------------------------------------------------------------------------------------
// Group geometry: each expanded group is laid out from the inside out, so its size is known
// before the level around it is laid out.

export const GROUP_PAD = 16
export const GROUP_HEADER = 40
export const PORT: Size = { width: 56, height: 22 }
/** ENTRY and EXIT as drawn: stood up when their text runs vertically. */
export const portSize = (text: TerminalText = 'horizontal'): Size =>
  text === 'vertical' ? { width: PORT.height, height: PORT.width } : PORT
const IN = '__in'
const OUT = '__out'

export type GroupChild =
  | { type: 'port'; id: string; parent: string; position: Point; side: 'in' | 'out' }
  | { type: 'node'; id: string; parent: string; position: Point; item: LevelItem }
  | { type: 'group'; id: string; parent: string; position: Point; item: LevelItem; size: Size }

/** `route`, when set, carries a line from one band to the next; points relative to the frame. */
export type GroupEdge = DraftEdge & { id: string; back: boolean; route?: Route }

export type GroupOptions = {
  /** Fold every level onto bands no longer than this along the flow; null: one band, as today. */
  maxLen?: number | null
  /** Children the user moved, by instance path, relative to their frame. */
  moved?: Record<string, Point>
  /** Which way ENTRY and EXIT write their text. */
  text?: TerminalText
}

export type GroupLayout = {
  path: string
  size: Size
  /** Parents before their children, as React Flow needs them; positions relative to the parent. */
  children: GroupChild[]
  edges: GroupEdge[]
}

export const portId = (group: string, side: 'in' | 'out') => `${group}::${side}`

/**
 * Lay out the expanded group `instance`: its level of the expansion between an entry and an exit
 * port, with expanded children laid out first so their real size is used.
 */
export function buildGroup(
  exp: Expansion,
  instance: string,
  expanded: ReadonlySet<string>,
  direction: Direction,
  opts: GroupOptions = {}
): GroupLayout {
  const { nodes, edges } = level(exp, instance)
  const moved = opts.moved ?? {}
  // A frame folded onto a band length keeps its header and padding inside that length too.
  const levelMax =
    opts.maxLen == null
      ? null
      : Math.max(
          1,
          opts.maxLen - (direction === 'TB' ? GROUP_HEADER + 2 * GROUP_PAD : 2 * GROUP_PAD)
        )
  const inner = new Map<string, GroupLayout>()
  for (const n of nodes) {
    if (
      n.kind === 'workflow' &&
      expanded.has(n.path) &&
      exp.groups.some((g) => g.path === n.path)
    ) {
      inner.set(
        n.path,
        buildGroup(exp, n.path, expanded, direction, {
          maxLen: levelMax,
          moved: opts.moved,
          text: opts.text
        })
      )
    }
  }
  const ends = terminals({ nodes, edges })
  const plain = (source: string, target: string): DraftEdge => ({ source, target, label: null })
  const all = {
    nodes,
    edges: [
      ...ends.starts.map((s) => plain(IN, s)),
      ...edges,
      ...ends.ends.map((e) => plain(e, OUT))
    ]
  }
  const portNode = (id: string): DraftNode => ({ ...nodes[0], id, kind: 'task' })
  const port = portSize(opts.text)
  const sizes: Record<string, Size> = { [IN]: port, [OUT]: port }
  for (const n of nodes) {
    sizes[n.id] = inner.get(n.path)?.size ?? defaultSize(n.kind)
  }
  const graph = { nodes: [portNode(IN), ...nodes, portNode(OUT)], edges: all.edges }
  const folded = foldedLayout(graph, direction, sizes, levelMax)
  const positions = folded.positions
  const mine = nodes.filter((n) => moved[n.id])
  // Lines from one band to the next, unless the user moved something here (they would be stale).
  const routes =
    levelMax !== null && !mine.length && folded.bands.length > 1
      ? bandRoutes(graph, positions, folded.bands, direction, sizes)
      : {}

  // The frame wraps its children and the lines between its bands, which run in lanes beside them.
  const boxes = Object.entries(positions).map(([id, p]) => ({ ...p, ...sizes[id] }))
  const bends = Object.values(routes).flatMap((r) => r.points ?? [])
  const minX = Math.min(...boxes.map((b) => b.x), ...bends.map((p) => p.x))
  const minY = Math.min(...boxes.map((b) => b.y), ...bends.map((p) => p.y))
  const maxX = Math.max(...boxes.map((b) => b.x + b.width), ...bends.map((p) => p.x))
  const maxY = Math.max(...boxes.map((b) => b.y + b.height), ...bends.map((p) => p.y))
  const shift = (p: Point): Point => ({
    x: p.x - minX + GROUP_PAD,
    y: p.y - minY + GROUP_HEADER + GROUP_PAD
  })
  const at = (id: string): Point => moved[id] ?? shift(positions[id])
  const size = {
    width: Math.max(maxX - minX + GROUP_PAD * 2, 320),
    height: maxY - minY + GROUP_HEADER + GROUP_PAD * 2
  }
  // A child moved by hand stays where it was dropped; the frame grows round it.
  for (const n of mine) {
    size.width = Math.max(size.width, moved[n.id].x + sizes[n.id].width + GROUP_PAD)
    size.height = Math.max(size.height, moved[n.id].y + sizes[n.id].height + GROUP_PAD)
  }
  const children: GroupChild[] = [
    { type: 'port', id: portId(instance, 'in'), parent: instance, position: at(IN), side: 'in' },
    { type: 'port', id: portId(instance, 'out'), parent: instance, position: at(OUT), side: 'out' }
  ]
  const nested: GroupLayout[] = []
  for (const n of nodes) {
    const g = inner.get(n.path)
    if (g) {
      children.push({
        type: 'group',
        id: n.path,
        parent: instance,
        position: at(n.id),
        item: n,
        size: g.size
      })
      nested.push(g)
    } else {
      children.push({ type: 'node', id: n.path, parent: instance, position: at(n.id), item: n })
    }
  }
  for (const g of nested) {
    children.push(...g.children)
  }

  const back = backEdges(all)
  const end = (id: string, side: 'in' | 'out') =>
    id === IN || id === OUT
      ? portId(instance, id === IN ? 'in' : 'out')
      : inner.has(id)
        ? portId(id, side)
        : id
  const groupEdges: GroupEdge[] = all.edges.map((e) => {
    const route = routes[`${e.source}->${e.target}`]
    return {
      id: `${instance}:${e.source}->${e.target}`,
      source: end(e.source, 'out'),
      target: end(e.target, 'in'),
      label: e.label,
      back: back.has(`${e.source}->${e.target}`),
      ...(route ? { route: { ...route, points: route.points?.map(shift) } } : {})
    }
  })
  for (const g of nested) {
    groupEdges.push(...g.edges)
  }
  return { path: instance, size, children, edges: groupEdges }
}
