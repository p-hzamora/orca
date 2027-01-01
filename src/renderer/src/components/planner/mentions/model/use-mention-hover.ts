import { useEffect, type RefObject } from 'react'
import { highlights } from './highlight-registry'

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
 * Shows that an openable mention is a link: under the pointer it gets the `planner-mention-hover`
 * underline and the textarea a pointer cursor. Hit-tested on the copy's ranges, without re-rendering.
 */
export function useMentionHover(
  textarea: RefObject<HTMLTextAreaElement | null>,
  openable: RefObject<Range[]>
): void {
  useEffect(() => {
    const el = textarea.current
    if (!el) {
      return
    }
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
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      hover(null)
    }
  }, [textarea, openable])
}
