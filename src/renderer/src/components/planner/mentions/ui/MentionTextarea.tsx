import { Bot, Package } from 'lucide-react'
import { useId, useRef, type ComponentProps } from 'react'
import { LinkActionPopover } from '@/components/link-actions/LinkActionPopover'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Catalog } from '../../../../../../shared/planner/planner-types'
import { TRIGGERS } from '../model/query'
import { useMentionLinks } from '../model/use-mention-links'
import { useMentionSuggestions } from '../model/use-mention-suggestions'
import { MentionHighlights } from './MentionHighlights'

type OwnedProps =
  | 'value'
  | 'onChange'
  | 'onKeyDown'
  | 'onSelect'
  | 'onBlur'
  | 'onClick'
  | 'role'
  | 'ref'
  | 'aria-autocomplete'
  | 'aria-expanded'
  | 'aria-controls'
  | 'aria-activedescendant'
  | 'aria-haspopup'

type MentionTextareaProps = Omit<ComponentProps<'textarea'>, OwnedProps> & {
  value: string
  onChange: (value: string) => void
  catalog: Catalog
  variant?: 'default' | 'code'
  /** Shown in the popup when the installed skills and agents could not be read. */
  unavailable?: boolean
}

/**
 * A textarea that suggests installed skills after `/` and agents after `@` (arrows move, Enter or
 * Tab inserts, Escape closes), highlights every mention, and opens a mentioned file on click. The
 * behaviour lives in `useMentionSuggestions` and `useMentionLinks`; this component only draws.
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
  const suggest = useMentionSuggestions({ ref, value, onChange, catalog })
  const links = useMentionLinks({ ref, value, catalog, unavailable, onOpen: suggest.dismiss })
  const { open, items, active, trigger } = suggest
  const optionId = (i: number): string => `${listId}-opt-${i}`
  const Icon = trigger?.kind === 'agent' ? Bot : Package

  return (
    <>
      <div className="relative">
        <MentionHighlights
          textarea={ref}
          value={value}
          isKnown={links.isKnown}
          canOpen={links.canOpen}
        />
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
            links.closeMenu()
            suggest.sync()
          }}
          onClick={links.onClick}
          onSelect={suggest.sync}
          onKeyDown={(e) => links.onKeyDown(e) || suggest.onKeyDown(e)}
          onBlur={suggest.close}
          // Positioned, so it paints over the highlight copy laid behind it.
          className={cn('relative', className)}
        />
      </div>
      <LinkActionPopover request={links.menu} onClose={links.closeMenu} onOpenSettings={null} />
      <span role="status" className="sr-only">
        {open ? suggest.announced : ''}
      </span>
      <Popover open={open}>
        <PopoverAnchor virtualRef={suggest.anchor} />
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
                      suggest.insert(i)
                    }}
                    onMouseMove={() => i !== active && suggest.setActive(i)}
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
