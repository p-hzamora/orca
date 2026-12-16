/**
 * The editor's layout for a page: the flow, and the inside of every expanded sub-workflow,
 * folded onto one band length, chosen so the whole drawing prints as big as it can on the page.
 * Pure: the canvas only draws what it returns.
 */
import {
  type Box,
  defaultSize,
  layout,
  type Size,
  TERMINAL_ROOM,
  type TerminalText,
  terminalSize
} from '../model/layout'
import { bandRoutes, foldedLayout } from '../model/layout-fold'
import type { Direction, Draft, Point } from '../model/model'
import type { Routes } from '../model/route'
import type { GroupLayout } from '../model/subflow-group'
import { type PageSpec, PX_PER_MM, printableArea, toPx } from './page'

export { bandRoutes }

type Draftish = Pick<Draft, 'nodes' | 'edges'>

export type PageResult = {
  /** The band length every level was folded onto; null without a page. */
  maxLen: number | null
  positions: Record<string, Point>
  /** The expanded sub-workflows, folded onto the same band length. */
  groups: Record<string, GroupLayout>
  /** Lines from one band of the top flow to the next. */
  routes: Routes
  scale: number
  size: Size
}

/** How many band lengths are tried between the shortest sensible one and no folding at all. */
const CANDIDATES = 40

/** The largest scale at which a drawing of this size fits the page's printable area. */
export function fitScale(size: Size, page: PageSpec): number {
  const area = toPx(printableArea(page))
  if (!size.width || !size.height) {
    return 1
  }
  return Math.min(area.width / size.width, area.height / size.height)
}

/** Room for Start and End at either end of the top flow. */
const endRoom = (direction: Direction, text: TerminalText = 'horizontal') =>
  TERMINAL_ROOM + (direction === 'TB' ? terminalSize(text).height : terminalSize(text).width)

/** The size of the drawing laid out in one band, as the editor draws it on a Free page. */
export function unfoldedSize(
  draft: Draftish,
  direction: Direction,
  sizes: Record<string, Size> = {},
  text: TerminalText = 'horizontal'
): Size {
  return foldedLayout(draft, direction, sizes, null, endRoom(direction, text)).size
}

/**
 * Lay the flow out for a page. `groupsFor(maxLen)` builds the expanded sub-workflows folded onto
 * a band length; the band length is searched so the drawing prints biggest (never counting past
 * natural size; ties go to the longer bands, so a flow that fits stays unfolded).
 */
export function pageLayout(
  draft: Draftish,
  direction: Direction,
  page: PageSpec | null,
  groupsFor: (maxLen: number | null) => Record<string, GroupLayout>,
  sizes: Record<string, Size> = {},
  /** Which way Start and End write their text: it sets the room they take at either end. */
  text: TerminalText = 'horizontal'
): PageResult {
  const build = (maxLen: number | null) => {
    const groups = groupsFor(maxLen)
    const all = {
      ...sizes,
      ...Object.fromEntries(Object.entries(groups).map(([id, g]) => [id, g.size]))
    }
    return {
      groups,
      all,
      folded: foldedLayout(draft, direction, all, maxLen, endRoom(direction, text))
    }
  }
  const plain = build(null)
  if (!page) {
    return {
      maxLen: null,
      positions: layout(draft, direction, plain.all),
      groups: plain.groups,
      routes: {},
      scale: 1,
      size: plain.folded.size
    }
  }

  const main = (s: Size) => (direction === 'TB' ? s.height : s.width)
  const longest = main(plain.folded.size)
  const leaf = Math.max(1, ...draft.nodes.map((n) => main(sizes[n.id] ?? defaultSize(n.kind))))
  let best = {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: widens the literal null so later candidates can assign a number.
    maxLen: null as number | null,
    ...plain,
    score: Math.min(fitScale(plain.folded.size, page), 1)
  }
  for (let i = 1; i <= CANDIDATES; i++) {
    const maxLen = longest * (leaf / longest) ** (i / CANDIDATES)
    const r = build(maxLen)
    const score = Math.min(fitScale(r.folded.size, page), 1)
    if (score > best.score + 1e-9) {
      best = { maxLen, ...r, score }
    }
  }
  const { folded } = best
  return {
    maxLen: best.maxLen,
    positions: folded.positions,
    groups: best.groups,
    routes:
      best.maxLen === null
        ? {}
        : bandRoutes(draft, folded.positions, folded.bands, direction, best.all),
    scale: fitScale(folded.size, page),
    size: folded.size
  }
}

/** The page drawn round a drawing: its printable area (frame) and whole sheet, and the fit. */
export function sheetAround(
  bounds: Box,
  page: PageSpec
): { scale: number; frame: Box; sheet: Box } {
  const scale = fitScale(bounds, page)
  const area = toPx(printableArea(page))
  const frame: Box = {
    width: area.width / scale,
    height: area.height / scale,
    x: bounds.x + (bounds.width - area.width / scale) / 2,
    y: bounds.y + (bounds.height - area.height / scale) / 2
  }
  const m = (page.margin * PX_PER_MM) / scale
  return {
    scale,
    frame,
    sheet: {
      x: frame.x - m,
      y: frame.y - m,
      width: frame.width + 2 * m,
      height: frame.height + 2 * m
    }
  }
}
