// Style properties copied to the mirror so its text wraps exactly like the textarea's.
export const COPIED = [
  'boxSizing',
  'width',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'textTransform',
  'wordSpacing',
  'tabSize',
  'textIndent'
] as const

/** Copies the textarea's box and font metrics, so text in `to` wraps exactly like the textarea's. */
export function copyTextMetrics(from: HTMLTextAreaElement, to: HTMLElement): void {
  const style = getComputedStyle(from)
  for (const key of COPIED) {
    to.style[key] = style[key]
  }
}

/**
 * Viewport position of the caret at `index` in a textarea, from a hidden mirror element that
 * wraps the text the same way. `top` is the caret line's top; `height` its line height.
 */
export function caretCoords(
  el: HTMLTextAreaElement,
  index: number
): { top: number; left: number; height: number } {
  const style = getComputedStyle(el)
  const mirror = document.createElement('div')
  for (const key of COPIED) {
    mirror.style[key] = style[key]
  }
  Object.assign(mirror.style, {
    position: 'absolute',
    visibility: 'hidden',
    top: '0',
    left: '-9999px',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    overflow: 'hidden'
  })
  mirror.textContent = el.value.slice(0, index)
  const marker = document.createElement('span')
  marker.textContent = el.value.slice(index) || '.'
  mirror.appendChild(marker)
  document.body.appendChild(mirror)
  const lineHeight = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.4
  const { offsetTop, offsetLeft } = marker
  document.body.removeChild(mirror)
  const box = el.getBoundingClientRect()
  return {
    top: box.top + offsetTop - el.scrollTop,
    left: box.left + offsetLeft - el.scrollLeft,
    height: lineHeight
  }
}
