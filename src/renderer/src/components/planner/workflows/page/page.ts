/**
 * The sheet a diagram is printed on: a DIN preset or a custom size, its orientation and its
 * margins, all in millimetres. Pure, so the fold and the print panel share one source of truth.
 */
export type Preset = 'A4' | 'A3' | 'custom'
export type Orientation = 'portrait' | 'landscape'
/** `width` and `height` are used for a custom page only; presets bring their own. */
export type PageSpec = {
  preset: Preset
  width: number
  height: number
  orientation: Orientation
  margin: number
}
export type Mm = { width: number; height: number }

/** DIN sizes, portrait. */
export const PRESETS: Record<'A4' | 'A3', Mm> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 }
}
export const DEFAULT_PAGE: PageSpec = {
  preset: 'A4',
  width: 210,
  height: 297,
  orientation: 'landscape',
  margin: 10
}
/** A canvas not measured yet is taken as a common laptop editor area. */
const FALLBACK_SCREEN = { width: 1100, height: 760 }

/** The visible canvas as a page: borderless, its size in millimetres at 96 px to the inch. */
export function screenPage(canvas: Mm): PageSpec {
  const c = canvas.width > 0 && canvas.height > 0 ? canvas : FALLBACK_SCREEN
  return {
    preset: 'custom',
    width: c.width / PX_PER_MM,
    height: c.height / PX_PER_MM,
    orientation: c.width >= c.height ? 'landscape' : 'portrait',
    margin: 0
  }
}

/** The least printable width or height worth drawing on. */
export const MIN_PRINTABLE = 20
/** CSS pixels per millimetre: browsers print at 96 px to the inch. */
export const PX_PER_MM = 96 / 25.4

/** The page as it lies: landscape puts the long side across. */
export function pageSize(p: PageSpec): Mm {
  const { width, height } = p.preset === 'custom' ? p : PRESETS[p.preset]
  const long = Math.max(width, height)
  const short = Math.min(width, height)
  return p.orientation === 'landscape'
    ? { width: long, height: short }
    : { width: short, height: long }
}

/** The page less its margin on every side. */
export function printableArea(p: PageSpec): Mm {
  const s = pageSize(p)
  return { width: s.width - 2 * p.margin, height: s.height - 2 * p.margin }
}

/** What is wrong with a page, if anything. */
export function checkPage(p: PageSpec): string[] {
  const problems: string[] = []
  if (p.preset === 'custom') {
    if (!Number.isFinite(p.width) || p.width <= 0) {
      problems.push('Width must be more than 0 mm.')
    }
    if (!Number.isFinite(p.height) || p.height <= 0) {
      problems.push('Height must be more than 0 mm.')
    }
  }
  if (!Number.isFinite(p.margin) || p.margin < 0) {
    problems.push('Margin cannot be negative.')
  }
  if (!problems.length) {
    const a = printableArea(p)
    if (a.width < MIN_PRINTABLE || a.height < MIN_PRINTABLE) {
      problems.push(`The margins leave less than ${MIN_PRINTABLE} mm to print on.`)
    }
  }
  return problems
}

export const toPx = (mm: Mm): Mm => ({ width: mm.width * PX_PER_MM, height: mm.height * PX_PER_MM })
