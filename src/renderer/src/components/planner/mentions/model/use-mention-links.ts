import { useState, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import type { LinkActionRequest } from '@/components/link-actions/link-action-request'
import { closeLinkActionRequest } from '@/components/link-actions/link-action-request'
import type { Catalog } from '../../../../../../shared/planner/planner-types'
import { caretCoords } from './caret'
import { mentionLinkRequest, openMentionFile } from './mention-link'
import { findCatalogItem, mentionSpans, type MentionSpan } from './query'

export type MentionLinks = {
  /** The link popover's request, or null when it is closed. */
  menu: LinkActionRequest | null
  closeMenu: (dismissed?: LinkActionRequest) => void
  /** False for a name the catalogue lacks: a typo. Always true while there is no catalogue. */
  isKnown: (span: MentionSpan) => boolean
  /** True for a mention whose file a click can open. */
  canOpen: (span: MentionSpan) => boolean
  onClick: (e: MouseEvent<HTMLTextAreaElement>) => void
  /** Escape closes the popover first; true when it did. */
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean
}

/**
 * The mentions of a textarea as links: which names the catalogue knows, and a click on an installed
 * skill or agent that offers its file (Ctrl or Cmd + click opens it at once).
 */
export function useMentionLinks({
  ref,
  value,
  catalog,
  unavailable,
  onOpen
}: {
  ref: RefObject<HTMLTextAreaElement | null>
  value: string
  catalog: Catalog
  unavailable: boolean
  /** Called with the clicked mention's start as the popover opens, to hide the suggestions. */
  onOpen: (start: number) => void
}): MentionLinks {
  const [menu, setMenu] = useState<LinkActionRequest | null>(null)

  const listOf = (span: MentionSpan) => (span.kind === 'skill' ? catalog.skills : catalog.agents)
  const empty = catalog.skills.length + catalog.agents.length === 0

  const isKnown = (span: MentionSpan): boolean =>
    unavailable || empty || findCatalogItem(listOf(span), span.name) !== undefined
  const canOpen = (span: MentionSpan): boolean =>
    findCatalogItem(listOf(span), span.name)?.path !== undefined

  const onClick = (e: MouseEvent<HTMLTextAreaElement>): void => {
    const el = ref.current
    if (!el || el.selectionStart !== el.selectionEnd) {
      return
    }
    const caret = el.selectionStart
    const span = mentionSpans(value).find((m) => m.start <= caret && caret <= m.end)
    const path = span ? findCatalogItem(listOf(span), span.name)?.path : undefined
    if (!span || !path) {
      return
    }
    if (e.ctrlKey || e.metaKey) {
      openMentionFile(path)
      return
    }
    onOpen(span.start)
    setMenu(mentionLinkRequest(path, caretCoords(el, span.start), () => el.focus()))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!menu || e.key !== 'Escape') {
      return false
    }
    e.preventDefault()
    e.stopPropagation()
    setMenu(null)
    return true
  }

  return {
    menu,
    closeMenu: (dismissed) => setMenu((current) => closeLinkActionRequest(current, dismissed)),
    isKnown,
    canOpen,
    onClick,
    onKeyDown
  }
}
