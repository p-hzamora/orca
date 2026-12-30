import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { WorkflowShow } from '#shared/planner/planner-types'
import { SectionTitle } from '../../ui/SectionTitle'
import type { Draft, interfaceNames } from '../model/model'
import { cn } from '@/lib/class-names'
import { Labeled, Hint, Tags } from './parts'
import { StrParams } from './ParamsEditor'

type PinnedEntry = { readonly name: string; readonly raw: string }
type PinnedGroup = { readonly store: string; readonly items: readonly PinnedEntry[] }
type PinnedGrouping = {
  readonly groups: readonly PinnedGroup[]
  readonly ungrouped: readonly PinnedEntry[]
}

type OpenWorkflow = (id: string, version: number) => void

const PINNED_COLLAPSE_AFTER = 8
const PINNED_SUFFIX = /^(.*\S) \((.+)\)$/s

function groupPinned(entries: readonly string[]): PinnedGrouping {
  const byStore = new Map<string, PinnedEntry[]>()
  const ungrouped: PinnedEntry[] = []
  for (const raw of new Set(entries)) {
    const match = PINNED_SUFFIX.exec(raw)
    if (!match) {
      ungrouped.push({ name: raw, raw })
      continue
    }
    const items = byStore.get(match[2]) ?? []
    items.push({ name: match[1], raw })
    byStore.set(match[2], items)
  }
  return {
    groups: [...byStore].map(([store, items]) => ({ store, items })),
    ungrouped
  }
}

function PinnedGroupList({
  store,
  items,
  onOpen
}: {
  store?: string
  items: readonly PinnedEntry[]
  onOpen?: OpenWorkflow
}): React.JSX.Element {
  return (
    <div
      role={store ? 'group' : undefined}
      aria-label={store}
      className="flex min-w-0 flex-col gap-1"
    >
      {store ? (
        <div className="break-all font-mono text-2xs text-muted-foreground" title={store}>
          {store}
        </div>
      ) : null}
      <ul className="flex min-w-0 flex-wrap gap-1">
        {items.map((entry) => (
          <li key={entry.raw} className="min-w-0 max-w-full">
            <PinnedBadge entry={entry} onOpen={onOpen} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A workflow of this store opens at the version that uses this one; a task is only named. */
function PinnedBadge({
  entry,
  onOpen
}: {
  entry: PinnedEntry
  onOpen?: OpenWorkflow
}): React.JSX.Element {
  const user = /^workflow:([^@]+)@(\d+)$/.exec(entry.raw)
  return user && onOpen ? (
    <Badge variant="compactOutline" className="max-w-full cursor-pointer" title={entry.raw} asChild>
      <button type="button" onClick={() => onOpen(user[1], Number(user[2]))}>
        <span className="truncate hover:underline">{entry.name}</span>
      </button>
    </Badge>
  ) : (
    <Badge variant="compactOutline" className="max-w-full" title={entry.raw}>
      <span className="truncate">{entry.name}</span>
    </Badge>
  )
}

function PinnedBy({
  entries,
  onOpen
}: {
  entries: readonly string[]
  onOpen?: OpenWorkflow
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState<boolean>(entries.length <= PINNED_COLLAPSE_AFTER)
  const grouping = groupPinned(entries)
  const title = t('planner.workflows.inspector.pinnedByCount', 'Pinned by ({{value0}})', {
    value0: entries.length
  })
  const list = (
    <div className="flex min-w-0 flex-col gap-2">
      {grouping.groups.map((group) => (
        <PinnedGroupList key={group.store} store={group.store} items={group.items} />
      ))}
      {grouping.ungrouped.length > 0 ? (
        <PinnedGroupList items={grouping.ungrouped} onOpen={onOpen} />
      ) : null}
    </div>
  )
  const collapsible = entries.length > PINNED_COLLAPSE_AFTER
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {collapsible ? (
        <Collapsible open={open} onOpenChange={setOpen}>
          <SectionTitle>
            <CollapsibleTrigger variant="row">
              <span className="flex min-w-0 items-center gap-1">
                <ChevronRight className="size-3 shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none" />
                {title}
              </span>
            </CollapsibleTrigger>
          </SectionTitle>
          <CollapsibleContent>
            <div className="pt-1.5">{list}</div>
          </CollapsibleContent>
        </Collapsible>
      ) : (
        <>
          <SectionTitle>{title}</SectionTitle>
          {list}
        </>
      )}
      <Hint>
        {t(
          'planner.workflows.inspector.pinnedCopyHint',
          'Tasks work on their own copy. Use Update this plan to bring an edit into them.'
        )}
      </Hint>
    </div>
  )
}

/** A comma separated list of names, with the ones found in the workflow a click away. */
export function NameList({
  label,
  names,
  suggestions,
  onChange
}: {
  label: string
  names: string[]
  suggestions: string[]
  onChange: (names: string[]) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-1">
      <Labeled label={label}>
        <Input
          variant="code"

          placeholder={t('planner.workflows.inspector.commaSeparated', 'comma separated')}
          defaultValue={names.join(', ')}
          onBlur={(e) => {
            const next = e.target.value
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean)
            if (next.join() !== names.join()) {
              onChange(next)
            }
          }}
        />
      </Labeled>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1">
        {suggestions.map((name) => {
          const on = names.includes(name)
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? names.filter((n) => n !== name) : [...names, name])}
              className={cn(
                'rounded-sm border px-1.5 py-0.5 font-mono text-2xs',
                on
                  ? 'border-ring bg-accent text-foreground'
                  : 'border-dashed border-input text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              )}
            >
              {on ? '' : '+ '}
              {name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function WorkflowInfo({
  draft,
  show,
  names,
  onDraft,
  onOpenWorkflow
}: {
  draft: Draft
  show?: WorkflowShow
  names: ReturnType<typeof interfaceNames>
  onDraft: (d: Draft) => void
  onOpenWorkflow?: OpenWorkflow
}): React.JSX.Element {
  const t = useTranslate()
  const stats: [string, number][] = show
    ? [
        [t('planner.workflows.inspector.started', 'Tasks started'), show.stats.started],
        [t('planner.workflows.inspector.finished', 'Finished'), show.stats.finished],
        [t('planner.workflows.inspector.passed', 'Passed verify'), show.stats.passed],
        [t('planner.workflows.inspector.failed', 'Failed attempts'), show.stats.failed_attempts]
      ]
    : []
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold">{draft.id}</h2>
        {show ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'planner.workflows.inspector.storeVersions',
              '{{value0}} store · versions {{value1}}',
              {
                value0: show.layer,
                value1: show.versions.join(', ')
              }
            )}
          </p>
        ) : null}
      </div>
      <Labeled label={t('planner.workflows.inspector.description', 'Description')}>
        <Textarea
          rows={3}
          value={draft.description}
          onChange={(e) => onDraft({ ...draft, description: e.target.value })}
        />
      </Labeled>
      {stats.length ? (
        <div className="grid grid-cols-2 gap-2">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-md bg-muted p-2.5">
              <div className="text-2xs text-muted-foreground">{label}</div>
              <div className="text-lg font-semibold">{value}</div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <SectionTitle>
          {t('planner.workflows.inspector.interface', 'Interface (as a sub-workflow)')}
        </SectionTitle>
        {(['inputs', 'outputs'] as const).map((key) => (
          <NameList
            key={`${key}:${draft.id}:${draft[key]?.join()}`}
            label={
              key === 'inputs'
                ? t('planner.workflows.inspector.inputsNeeded', 'Inputs it needs')
                : t('planner.workflows.inspector.outputsPublished', 'Outputs it publishes')
            }
            names={draft[key] ?? []}
            suggestions={names[key]}
            onChange={(next) => onDraft({ ...draft, [key]: next })}
          />
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <SectionTitle>{t('planner.workflows.inspector.parameters', 'Parameters')}</SectionTitle>
        {Object.keys(draft.params).length === 0 ? <Tags items={[]} /> : null}
        {Object.entries(draft.params)
          .filter(([, p]) => p.type !== 'str')
          .map(([name, p]) => (
            <div key={name} className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs">
              {name}: {p.type}
              {p.default != null ? ` = ${p.default}` : ''}
            </div>
          ))}
        <StrParams params={draft.params} onChange={(params) => onDraft({ ...draft, params })} />
      </div>
      {show && show.pinned_by.length > 0 ? (
        <PinnedBy key={draft.id} entries={show.pinned_by} onOpen={onOpenWorkflow} />
      ) : null}
      <Hint>
        {t(
          'planner.workflows.inspector.help',
          "Select a node to edit it. Drag from a node's handle to another node to connect them."
        )}
      </Hint>
    </div>
  )
}
