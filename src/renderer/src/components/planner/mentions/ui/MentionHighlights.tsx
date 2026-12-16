import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { copyTextMetrics } from '../model/caret'
import { mentionSpans, type MentionSpan } from '../model/query'
import './mention-highlights.css'

const FONT_SHAPING = [
  'fontFeatureSettings',
  'fontVariationSettings',
  'fontKerning',
  'fontStretch',
  'fontOpticalSizing',
  'fontVariantLigatures',
  'textRendering'
] as const

type Registry = { known: Highlight; unknown: Highlight; hover: Highlight }
let registry: Registry | null | undefined

/** One shared pair of named highlights; every field adds and removes only its own ranges. */
function highlights(): Registry | null {
  if (registry === undefined) {
    registry =
      typeof Highlight === 'function' && 'highlights' in CSS
        ? { known: new Highlight(), unknown: new Highlight(), hover: new Highlight() }
        : null
    if (registry) {
      CSS.highlights.set('planner-mention', registry.known)
      CSS.highlights.set('planner-mention-unknown', registry.unknown)
      CSS.highlights.set('planner-mention-hover', registry.hover)
    }
  }
  return registry
}

/** Lays the copy exactly over the textarea, scrolled like it. */
function alignOverlay(
  el: HTMLTextAreaElement | null,
  overlay: HTMLDivElement | null,
  inner: HTMLDivElement | null
): void {
  if (!el || !overlay || !inner) {
    return
  }
  copyTextMetrics(el, overlay)
  const style = getComputedStyle(el)
  // Shaping settings change glyph widths; without them the copy drifts along a line.
  for (const key of FONT_SHAPING) {
    overlay.style[key] = style[key]
  }
  // The textarea's scrollbar narrows its text; the overlay has none, so it pads by the same width.
  const scrollbar =
    el.offsetWidth -
    el.clientWidth -
    Number.parseFloat(style.borderLeftWidth) -
    Number.parseFloat(style.borderRightWidth)
  overlay.style.paddingRight = `${Number.parseFloat(style.paddingRight) + Math.max(0, scrollbar)}px`
  inner.style.transform = `translate(${-el.scrollLeft}px, ${-el.scrollTop}px)`
}

/** The openable mention range under the pointer, measured on the copy since it shares the textarea's layout. */
function rangeAt(ranges: Range[], x: number, y: number): Range | null {
  for (const range of ranges) {
    for (const rect of range.getClientRects()) {
      if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
        return range
      }
    }
  }
  return null
}

/**
 * Marks the skill and agent mentions in a textarea: a text copy laid exactly over it, invisible but
 * for highlight ranges, because a textarea's own text cannot hold ranges. Unknown names get a typo
 * underline.
 */
export function MentionHighlights({
  textarea,
  value,
  isKnown,
  canOpen
}: {
  textarea: RefObject<HTMLTextAreaElement | null>
  value: string
  isKnown: (span: MentionSpan) => boolean
  /** A mention a click opens; it underlines and shows a pointer on hover. */
  canOpen: (span: MentionSpan) => boolean
}): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  const owned = useRef<{ known: Range[]; unknown: Range[] }>({ known: [], unknown: [] })
  const openable = useRef<Range[]>([])

  const align = (): void => alignOverlay(textarea.current, box.current, text.current)

  useLayoutEffect(() => {
    align()
    const registered = highlights()
    const node = text.current?.firstChild
    const mine = owned.current
    const next: { known: Range[]; unknown: Range[] } = { known: [], unknown: [] }
    const links: Range[] = []
    if (registered && node instanceof Text) {
      for (const span of mentionSpans(value)) {
        const range = new Range()
        range.setStart(node, span.start)
        range.setEnd(node, span.end)
        ;(isKnown(span) ? next.known : next.unknown).push(range)
        if (canOpen(span)) {
          links.push(range)
        }
      }
    }
    openable.current = links
    if (registered) {
      mine.known.forEach((r) => registered.known.delete(r))
      mine.unknown.forEach((r) => registered.unknown.delete(r))
      next.known.forEach((r) => registered.known.add(r))
      next.unknown.forEach((r) => registered.unknown.add(r))
    }
    owned.current = next
  })

  useEffect(() => {
    const el = textarea.current
    if (!el) {
      return
    }
    const sync = (): void => alignOverlay(el, box.current, text.current)
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    el.addEventListener('scroll', sync)
    let hovered: Range | null = null
    const hover = (range: Range | null): void => {
      if (range === hovered) {
        return
      }
      const registered = highlights()
      if (hovered) {
        registered?.hover.delete(hovered)
      }
      if (range) {
        registered?.hover.add(range)
      }
      hovered = range
      el.style.cursor = range ? 'pointer' : ''
    }
    const move = (e: PointerEvent): void => hover(rangeAt(openable.current, e.clientX, e.clientY))
    const leave = (): void => hover(null)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', sync)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      hover(null)
      const registered = highlights()
      if (registered) {
        owned.current.known.forEach((r) => registered.known.delete(r))
        owned.current.unknown.forEach((r) => registered.unknown.delete(r))
      }
    }
  }, [textarea])

  return (
    <div
      ref={box}
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden border-transparent whitespace-pre-wrap text-transparent [overflow-wrap:break-word]"
    >
      <div ref={text} data-planner-mention-text="">
        {value}
      </div>
    </div>
  )
}
