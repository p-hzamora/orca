import { Bot, Check, ChevronDown, Package, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { CatalogItem } from '../../../../../../shared/planner/planner-types'
import type { MentionKind } from '../model/query'

/** Picks an installed skill or agent by name, so a step never names one with a typo. */
export function CatalogNamePicker({
  kind,
  items,
  value,
  unavailable = false,
  onChange,
  'aria-label': ariaLabel
}: {
  kind: MentionKind
  items: readonly CatalogItem[]
  value: string
  unavailable?: boolean
  onChange: (name: string) => void
  'aria-label'?: string
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const Icon = kind === 'agent' ? Bot : Package
  // A name saved before, or from another machine, stays visible and flagged rather than dropped.
  const missing = value !== '' && !items.some((item) => item.name === value)
  const placeholder =
    kind === 'agent'
      ? t('planner.steps.pickAgent', 'Choose an agent')
      : t('planner.steps.pickSkill', 'Choose a skill')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          className="min-w-0 flex-1 justify-between"
        >
          <span
            className={cn('flex min-w-0 items-center gap-2', !value && 'text-muted-foreground')}
          >
            {missing ? (
              <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-destructive" />
            ) : (
              <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate font-mono text-xs">{value || placeholder}</span>
          </span>
          <ChevronDown aria-hidden className="size-3.5 shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        tone="panel"
        className="w-(--radix-popover-trigger-width) min-w-72"
      >
        <Command>
          <CommandInput
            placeholder={
              kind === 'agent'
                ? t('planner.steps.searchAgents', 'Search agents…')
                : t('planner.steps.searchSkills', 'Search skills…')
            }
          />
          <CommandList>
            <CommandEmpty>
              {unavailable
                ? t('planner.mentions.unavailable', 'Skill catalogue unavailable')
                : t('planner.mentions.none', 'No matches')}
            </CommandEmpty>
            {missing ? (
              <CommandGroup>
                <CommandItem value={value} disabled>
                  <TriangleAlert aria-hidden className="size-3.5 text-destructive" />
                  <span className="font-mono text-xs">{value}</span>
                  <span className="ml-auto text-2xs text-muted-foreground">
                    {t('planner.steps.notInstalled', 'Not installed')}
                  </span>
                </CommandItem>
              </CommandGroup>
            ) : null}
            <CommandGroup>
              {items.map((item) => (
                <CommandItem
                  key={item.name}
                  value={item.name}
                  keywords={[item.description]}
                  onSelect={() => {
                    onChange(item.name)
                    setOpen(false)
                  }}
                >
                  <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0 self-start" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-xs">{item.name}</div>
                    {item.description ? (
                      <div className="line-clamp-2 text-2xs text-muted-foreground">
                        {item.description}
                      </div>
                    ) : null}
                  </div>
                  {item.name === value ? (
                    <Check aria-hidden className="size-3.5 shrink-0 self-start" />
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
