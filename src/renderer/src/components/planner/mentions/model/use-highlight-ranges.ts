import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { highlights } from './highlight-registry'
import { mentionSpans, type MentionSpan } from './query'

type Owned = { known: Range[]; unknown: Range[] }

/**
 * Registers a range over every mention in the copy's text: known names in `planner-mention`, unknown
 * ones in `planner-mention-unknown`. Returns the ranges a click can open, for hover hit-testing.
 */
export function useHighlightRanges(
  text: RefObject<HTMLDivElement | null>,
  value: string,
  isKnown: (span: MentionSpan) => boolean,
  canOpen: (span: MentionSpan) => boolean
): RefObject<Range[]> {
  const owned = useRef<Owned>({ known: [], unknown: [] })
  const openable = useRef<Range[]>([])

  useLayoutEffect(() => {
    const registered = highlights()
    const node = text.current?.firstChild
    const next: Owned = { known: [], unknown: [] }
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
      owned.current.known.forEach((r) => registered.known.delete(r))
      owned.current.unknown.forEach((r) => registered.unknown.delete(r))
      next.known.forEach((r) => registered.known.add(r))
      next.unknown.forEach((r) => registered.unknown.add(r))
    }
    owned.current = next
  })

  // The registry outlives this field, so its ranges leave with it.
  useEffect(
    () => () => {
      const registered = highlights()
      if (registered) {
        owned.current.known.forEach((r) => registered.known.delete(r))
        owned.current.unknown.forEach((r) => registered.unknown.delete(r))
      }
    },
    []
  )

  return openable
}
