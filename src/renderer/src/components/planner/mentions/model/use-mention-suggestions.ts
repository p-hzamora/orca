import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject
} from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { Catalog, CatalogItem } from '../../../../../../shared/planner/planner-types'
import { caretCoords } from './caret'
import { applyMention, findTrigger, rankItems, type Trigger } from './query'

type CaretRect = { top: number; left: number; height: number }

const ANNOUNCE_DELAY_MS = 400

export type MentionSuggestions = {
  trigger: Trigger | null
  items: CatalogItem[]
  open: boolean
  active: number
  setActive: (index: number) => void
  /** Text for the screen-reader status line, set a moment after the list settles. */
  announced: string
  /** Where the popup hangs: the trigger character's box. */
  anchor: { current: { getBoundingClientRect: () => DOMRect } }
  /** Re-reads the caret; call after every change and selection move. */
  sync: () => void
  close: () => void
  /** Hides the popup for the mention starting at `start` until the caret leaves it. */
  dismiss: (start: number) => void
  insert: (index: number) => void
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void
}

/**
 * The `/` skill and `@` agent suggestions of a textarea: which trigger the caret is in, the ranked
 * items, the highlighted one, and the keys that move, insert and dismiss. DOM focus stays in the
 * textarea; the list is announced through `aria-activedescendant` and a delayed status line.
 */
export function useMentionSuggestions({
  ref,
  value,
  onChange,
  catalog
}: {
  ref: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (value: string) => void
  catalog: Catalog
}): MentionSuggestions {
  const t = useTranslate()
  const [trigger, setTrigger] = useState<Trigger | null>(null)
  const [dismissed, setDismissed] = useState<number | null>(null)
  const [active, setActive] = useState(0)
  const [caret, setCaret] = useState<CaretRect | null>(null)
  const [announced, setAnnounced] = useState('')
  const caretAfter = useRef<number | null>(null)

  const items = useMemo(
    () =>
      trigger
        ? rankItems(trigger.kind === 'skill' ? catalog.skills : catalog.agents, trigger.query)
        : [],
    [trigger, catalog]
  )
  const open = trigger !== null && trigger.start !== dismissed && caret !== null

  const sync = (): void => {
    const el = ref.current
    if (!el) {
      return
    }
    const next =
      el.selectionStart === el.selectionEnd ? findTrigger(el.value, el.selectionStart) : null
    setTrigger(next)
    setActive(0)
    if (next) {
      // Measured only while a trigger is active, never on every keystroke.
      setCaret(caretCoords(el, next.start))
    } else {
      setDismissed(null)
      setCaret(null)
    }
  }

  const close = (): void => {
    setTrigger(null)
    setDismissed(null)
    setCaret(null)
  }

  // The controlled value re-renders before the caret can move past an inserted mention.
  useLayoutEffect(() => {
    const el = ref.current
    if (el && caretAfter.current !== null) {
      el.setSelectionRange(caretAfter.current, caretAfter.current)
      caretAfter.current = null
    }
  }, [value, ref])

  useEffect(() => {
    if (!open) {
      return
    }
    const timer = window.setTimeout(
      () =>
        setAnnounced(
          items.length > 0
            ? t('planner.mentions.count', '{{value0}} suggestions', { value0: items.length })
            : t('planner.mentions.none', 'No matches')
        ),
      ANNOUNCE_DELAY_MS
    )
    return () => window.clearTimeout(timer)
  }, [open, items.length, t])

  const insert = (i: number): void => {
    const el = ref.current
    const current = el ? findTrigger(el.value, el.selectionStart) : null
    if (!el || !current || current.kind !== trigger?.kind || !items[i]) {
      return
    }
    const next = applyMention(el.value, current, items[i])
    close()
    if (next.text === el.value) {
      el.setSelectionRange(next.caret, next.caret)
      return
    }
    caretAfter.current = next.caret
    onChange(next.text)
  }

  // Enter confirms an IME candidate while composing, so it never inserts then.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (!open || e.nativeEvent.isComposing) {
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (items.length === 0) {
        return
      }
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => (a + step + items.length) % items.length)
    } else if ((e.key === 'Enter' || e.key === 'Tab') && items.length > 0) {
      e.preventDefault()
      insert(active)
    } else if (e.key === 'Escape' && trigger) {
      e.preventDefault()
      e.stopPropagation()
      setDismissed(trigger.start)
    }
  }

  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: (): DOMRect =>
          new DOMRect(caret?.left ?? 0, caret?.top ?? 0, 1, caret?.height ?? 0)
      }
    }),
    [caret]
  )

  return {
    trigger,
    items,
    open,
    active,
    setActive,
    announced,
    anchor,
    sync,
    close,
    dismiss: setDismissed,
    insert,
    onKeyDown
  }
}
