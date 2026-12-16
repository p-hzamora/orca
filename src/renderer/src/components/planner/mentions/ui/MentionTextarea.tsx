import { Bot, Package } from 'lucide-react'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent
} from 'react'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Catalog } from '../../../../../../shared/planner/planner-types'
import { caretCoords } from '../model/caret'
import {
  applyMention,
  findCatalogItem,
  findTrigger,
  mentionSpans,
  rankItems,
  TRIGGERS,
  type MentionSpan,
  type Trigger
} from '../model/query'
import { MentionHighlights } from './MentionHighlights'
import { LinkActionPopover } from '@/components/link-actions/LinkActionPopover'
import {
  closeLinkActionRequest,
  type LinkActionRequest
} from '@/components/link-actions/link-action-request'
import { mentionLinkRequest, openMentionFile } from '../model/mention-link'

type OwnedProps =
  | 'value'
  | 'onChange'
  | 'onKeyDown'
  | 'onSelect'
  | 'onBlur'
  | 'role'
  | 'ref'
  | 'aria-autocomplete'
  | 'aria-expanded'
  | 'aria-controls'
  | 'aria-activedescendant'
  | 'aria-haspopup'

type CaretRect = { top: number; left: number; height: number }

type MentionTextareaProps = Omit<ComponentProps<'textarea'>, OwnedProps> & {
  value: string
  onChange: (value: string) => void
  catalog: Catalog
  variant?: 'default' | 'code'
  /** Shown in the popup when the installed skills and agents could not be read. */
  unavailable?: boolean
}

const ANNOUNCE_DELAY_MS = 400

/**
 * A textarea that suggests installed skills after `/` and agents after `@`: arrows move, Enter or
 * Tab inserts, Escape closes, a click inserts. DOM focus never leaves the textarea.
 */
export function MentionTextarea({
  value,
  onChange,
  catalog,
  unavailable = false,
  variant,
  className,
  ...props
}: MentionTextareaProps): React.JSX.Element {
  const t = useTranslate()
  const ref = useRef<HTMLTextAreaElement>(null)
  const listId = useId()
  const [trigger, setTrigger] = useState<Trigger | null>(null)
  const [dismissed, setDismissed] = useState<number | null>(null)
  const [active, setActive] = useState(0)
  const [caret, setCaret] = useState<CaretRect | null>(null)
  const [announced, setAnnounced] = useState('')
  const caretAfter = useRef<number | null>(null)
  const [menu, setMenu] = useState<LinkActionRequest | null>(null)

  const items = useMemo(
    () =>
      trigger
        ? rankItems(trigger.kind === 'skill' ? catalog.skills : catalog.agents, trigger.query)
        : [],
    [trigger, catalog]
  )
  const open = trigger !== null && trigger.start !== dismissed && caret !== null
  const optionId = (i: number): string => `${listId}-opt-${i}`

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
  }, [value])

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

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (menu && e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setMenu(null)
      return
    }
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

  const virtualRef = useMemo(
    () => ({
      current: {
        getBoundingClientRect: (): DOMRect =>
          new DOMRect(caret?.left ?? 0, caret?.top ?? 0, 1, caret?.height ?? 0)
      }
    }),
    [caret]
  )
  const Icon = trigger?.kind === 'agent' ? Bot : Package

  const isKnown = (span: MentionSpan): boolean => {
    const listed = span.kind === 'skill' ? catalog.skills : catalog.agents
    // Without a catalogue nothing can be called a typo.
    return unavailable || catalog.skills.length + catalog.agents.length === 0
      ? true
      : findCatalogItem(listed, span.name) !== undefined
  }

  const fileOf = (span: MentionSpan): string | undefined =>
    findCatalogItem(span.kind === 'skill' ? catalog.skills : catalog.agents, span.name)?.path
  const canOpen = (span: MentionSpan): boolean => fileOf(span) !== undefined

  // A click on an installed skill or agent offers its file; Ctrl or Cmd + click opens it at once.
  const onClick = (e: MouseEvent<HTMLTextAreaElement>): void => {
    const el = ref.current
    if (!el || el.selectionStart !== el.selectionEnd) {
      return
    }
    const caret = el.selectionStart
    const span = mentionSpans(value).find((m) => m.start <= caret && caret <= m.end)
    const listed = span ? (span.kind === 'skill' ? catalog.skills : catalog.agents) : []
    const item = span && findCatalogItem(listed, span.name)
    if (!span || !item?.path) {
      return
    }
    if (e.ctrlKey || e.metaKey) {
      openMentionFile(item.path)
      return
    }
    setDismissed(span.start)
    setMenu(mentionLinkRequest(item.path, caretCoords(el, span.start), () => el.focus()))
  }

  return (
    <>
      <div className="relative">
        <MentionHighlights textarea={ref} value={value} isKnown={isKnown} canOpen={canOpen} />
        <Textarea
          {...props}
          ref={ref}
          value={value}
          role="combobox"
          aria-haspopup="listbox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && items.length > 0 ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          variant={variant}
          onChange={(e) => {
            onChange(e.target.value)
            setMenu(null)
            sync()
          }}
          onClick={onClick}
          onSelect={sync}
          onKeyDown={onKeyDown}
          onBlur={close}
          // Positioned, so it paints over the highlight copy laid behind it.
          className={cn('relative', className)}
        />
      </div>
      <LinkActionPopover
        request={menu}
        onClose={(dismissed) => setMenu((current) => closeLinkActionRequest(current, dismissed))}
        onOpenSettings={null}
      />
      <span role="status" className="sr-only">
        {open ? announced : ''}
      </span>
      <Popover open={open}>
        <PopoverAnchor virtualRef={virtualRef} />
        <PopoverContent
          align="start"
          side="bottom"
          tone="menu"
          className="w-80 max-w-[90vw]"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div
            id={listId}
            role="listbox"
            aria-label={t('planner.mentions.listLabel', 'Suggestions')}
            className="scrollbar-sleek max-h-64 overflow-y-auto p-1"
          >
            {items.length === 0 ? (
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                {unavailable
                  ? t('planner.mentions.unavailable', 'Skill catalogue unavailable')
                  : t('planner.mentions.none', 'No matches')}
              </p>
            ) : (
              items.map((item, i) => {
                const mention = TRIGGERS[trigger?.kind ?? 'skill'] + item.name
                return (
                  <div
                    key={item.name}
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      insert(i)
                    }}
                    onMouseMove={() => i !== active && setActive(i)}
                    className={cn(
                      'flex cursor-pointer items-start gap-2 rounded-sm px-2 py-1.5',
                      i === active && 'bg-accent text-accent-foreground'
                    )}
                  >
                    <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <div className="truncate font-mono text-xs">{mention}</div>
                      {item.description ? (
                        <div className="line-clamp-2 text-2xs text-muted-foreground">
                          {item.description}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  )
}
