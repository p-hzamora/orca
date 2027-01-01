import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { copyTextMetrics } from './caret'

const FONT_SHAPING = [
  'fontFeatureSettings',
  'fontVariationSettings',
  'fontKerning',
  'fontStretch',
  'fontOpticalSizing',
  'fontVariantLigatures',
  'textRendering'
] as const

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

/**
 * Keeps an invisible text copy laid exactly over a textarea: same text metrics, same wrapping width
 * (the textarea's scrollbar included), scrolled like it. Re-aligns after every render, on resize and
 * on scroll.
 */
export function useOverlayAlignment(
  textarea: RefObject<HTMLTextAreaElement | null>,
  box: RefObject<HTMLDivElement | null>,
  text: RefObject<HTMLDivElement | null>
): void {
  useLayoutEffect(() => {
    alignOverlay(textarea.current, box.current, text.current)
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
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', sync)
    }
  }, [textarea, box, text])
}
