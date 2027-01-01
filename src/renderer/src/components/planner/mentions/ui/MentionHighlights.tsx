import { useRef, type RefObject } from 'react'
import type { MentionSpan } from '../model/query'
import { useHighlightRanges } from '../model/use-highlight-ranges'
import { useMentionHover } from '../model/use-mention-hover'
import { useOverlayAlignment } from '../model/use-overlay-alignment'
import './mention-highlights.css'

/**
 * Marks the skill and agent mentions in a textarea: a text copy laid exactly over it, invisible but
 * for highlight ranges, because a textarea's own text cannot hold ranges. Unknown names get a typo
 * underline; openable ones underline on hover.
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
  useOverlayAlignment(textarea, box, text)
  const openable = useHighlightRanges(text, value, isKnown, canOpen)
  useMentionHover(textarea, openable)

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
