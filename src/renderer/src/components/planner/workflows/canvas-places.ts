import { sheetAround } from './page/fold'
import type { PageFlowNode } from './page/PageNode'
import type { PageSpec } from './page/page'
import { TERMINAL_ROOM, type Box, type Size } from './layout'
import { END, START, type Draft, type Point } from './model'
import type { GroupFlowNode, PortFlowNode } from './SubflowNode'
import type { StepFlowNode } from './StepNode'
import type { TerminalFlowNode } from './TerminalNode'

export type FlowNode = StepFlowNode | TerminalFlowNode | GroupFlowNode | PortFlowNode | PageFlowNode
export const fixed = {
  draggable: false,
  selectable: false,
  deletable: false,
  connectable: false
} as const
export const isTerminal = (id: string): boolean => id === START || id === END
export const isEnd = (id: string): boolean =>
  isTerminal(id) || id.endsWith('::in') || id.endsWith('::out')

type PlaceArgs = {
  draft: Draft
  positions: Record<string, Point>
  sizeOf: (id: string) => Size
  direction: 'TB' | 'LR'
  TERMINAL: Size
  ends: { starts: string[]; ends: string[] }
}

/** Start and End, placed beyond the first and last nodes of the flow until the user drags one. */
export function terminalPlaces(a: PlaceArgs): Partial<Record<string, Point>> {
  const { draft, positions, sizeOf, direction, TERMINAL, ends } = a
  const placed = draft.nodes.filter((n) => positions[n.id])
  if (!placed.length) {
    return {}
  }
  const box = (id: string): Box => ({ ...positions[id], ...sizeOf(id) })
  const tb = direction === 'TB'
  const centre = (ids: string[]) => {
    const bs = ids.filter((id) => positions[id]).map(box)
    return (
      bs.reduce((t, b) => t + (tb ? b.x + b.width / 2 : b.y + b.height / 2), 0) /
      Math.max(1, bs.length)
    )
  }
  const all = placed.map((n) => box(n.id))
  const half = (tb ? TERMINAL.width : TERMINAL.height) / 2
  // Only the nodes in a terminator's own column (or row) decide how far out it sits, so in a
  // flow folded into bands Start heads the first band and End closes the last one.
  const inLine = (c: number) =>
    all.filter((b) =>
      tb ? b.x < c + half && c - half < b.x + b.width : b.y < c + half && c - half < b.y + b.height
    )
  const at = (cross: number, main: number): Point =>
    tb ? { x: cross - TERMINAL.width / 2, y: main } : { x: main, y: cross - TERMINAL.height / 2 }
  const mainSize = tb ? TERMINAL.height : TERMINAL.width
  const cs = centre(ends.starts)
  const ce = centre(ends.ends)
  const heads = [...inLine(cs), ...ends.starts.filter((id) => positions[id]).map(box)]
  const tails = [...inLine(ce), ...ends.ends.filter((id) => positions[id]).map(box)]
  const first = Math.min(...(heads.length ? heads : all).map((b) => (tb ? b.y : b.x)))
  const last = Math.max(
    ...(tails.length ? tails : all).map((b) => (tb ? b.y + b.height : b.x + b.width))
  )
  return {
    [START]: positions[START] ?? at(cs, first - TERMINAL_ROOM - mainSize),
    [END]: positions[END] ?? at(ce, last + TERMINAL_ROOM)
  }
}

/** The sheet the drawing as it stands fits on, centred on it. */
export function pageOutline(a: {
  page: PageSpec | null
  draft: Draft
  positions: Record<string, Point>
  sizeOf: (id: string) => Size
  terminalAt: Partial<Record<string, Point>>
  TERMINAL: Size
}): ReturnType<typeof sheetAround> | null {
  const { page, draft, positions, sizeOf, terminalAt, TERMINAL } = a
  if (!page) {
    return null
  }
  const boxes: Box[] = draft.nodes
    .filter((n) => positions[n.id])
    .map((n) => ({ ...positions[n.id], ...sizeOf(n.id) }))
  for (const id of [START, END]) {
    if (terminalAt[id]) {
      boxes.push({ ...terminalAt[id]!, ...TERMINAL })
    }
  }
  if (!boxes.length) {
    return null
  }
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const bounds = {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y
  }
  return sheetAround(bounds, page)
}
