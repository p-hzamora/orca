import { Plus, Search, Trash2, Eraser } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { CliError, StepDefinitionEntry } from '#shared/planner/planner-types'
import { PlannerPanelEmpty } from '../ui/PlannerPanelEmpty'
import { KindIcon, matches, ProfileBadge } from '../domain/StepBits'
import { CliErrorBlock } from './CliErrorBlock'
import { inScope, scopeCounts, stepKey, type Scope } from '../domain/scope'
import { ScopeFilter } from '../domain/ScopeFilter'
import { shownRef } from '../domain/step-ref'

type StepListProps = {
  entries: readonly StepDefinitionEntry[]
  loading: boolean
  error: CliError | undefined
  selectedKey: string | null
  scope: Scope
  onScopeChange: (scope: Scope) => void
  onSelect: (entry: StepDefinitionEntry) => void
  onNew: () => void
  onRetry: () => void
  onDelete: (entry: StepDefinitionEntry) => void
  onPrune: () => void
}

export function StepList({
  entries,
  loading,
  error,
  selectedKey,
  scope,
  onScopeChange,
  onSelect,
  onNew,
  onRetry,
  onDelete,
  onPrune
}: StepListProps): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const matched = useMemo(
    () =>
      entries.filter((e) => matches({ name: e.step.id, description: e.step.description }, query)),
    [entries, query]
  )
  const counts = scopeCounts(matched)
  const shown = matched.filter((e) => inScope(e.layer, scope))
  const steps = entries.map((e) => ({ step: e.step, versions: e.versions }))

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-2 py-2">
      <div className="flex items-center gap-2 px-(--rail-page-gutter)">
        <search className="relative min-w-0 flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="text"
            value={query}
            inset="leadingIcon"
            density="compact"
            aria-label={t('planner.steps.search', 'Search steps')}
            placeholder={t('planner.steps.searchPlaceholder', 'Search steps…')}
            onChange={(e) => setQuery(e.target.value)}
          />
        </search>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon-toolbar"
              aria-label={t('planner.steps.prune', 'Prune old versions')}
              onClick={onPrune}
            >
              <Eraser />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {t('planner.steps.prune', 'Prune old versions')}
          </TooltipContent>
        </Tooltip>
        <Button type="button" size="toolbar" onClick={onNew}>
          <Plus aria-hidden />
          {t('planner.steps.new', 'New step')}
        </Button>
      </div>
      <ScopeFilter
        value={scope}
        counts={counts}
        onChange={onScopeChange}
        className="mx-(--rail-page-gutter)"
      />
      {error ? (
        <CliErrorBlock error={error} onRetry={onRetry} />
      ) : (
        <ScrollArea
          className="min-h-0 flex-1"
          viewportClassName="[&>div]:block!"
          aria-busy={loading}
        >
          {loading && entries.length === 0 ? (
            <div className="flex flex-col gap-2 px-(--rail-page-gutter) py-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded-md bg-muted/60" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <PlannerPanelEmpty
              title={t('planner.steps.emptyTitle', 'No steps yet')}
              body={t('planner.steps.emptyBody', 'Reusable steps appear here.')}
            />
          ) : shown.length === 0 ? (
            <p className="px-(--rail-page-gutter) py-3 text-xs text-muted-foreground">
              {t('planner.steps.noMatches', 'No steps match')}
            </p>
          ) : (
            <ul
              aria-label={t('planner.steps.listLabel', 'Steps')}
              className="flex flex-col gap-0.5 px-2"
            >
              {shown.map((e) => {
                const key = stepKey(e)
                const active = key === selectedKey
                return (
                  <li key={key} className="group/step relative">
                    <button
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => onSelect(e)}
                      className={cn(
                        'flex w-full min-w-0 flex-col gap-0.5 rounded-md px-2 py-1.5 pr-9 text-left hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
                        active && 'bg-accent'
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <KindIcon kind={e.step.kind} />
                        <span className="truncate font-mono text-xs font-medium">{e.step.id}</span>
                        <span className="font-mono text-2xs text-muted-foreground">
                          {shownRef(`${e.step.id}@${e.step.version}`, steps).slice(
                            e.step.id.length
                          )}
                        </span>
                        <ProfileBadge profile={e.step.profile} />
                        {e.step.implements ? (
                          <Badge variant="outline">
                            <span className="truncate font-mono">
                              {e.step.implements}:{e.step.variant}
                            </span>
                          </Badge>
                        ) : null}
                        <span className="flex-1" />
                        {e.layer === 'user' ? (
                          <Badge variant="secondary">{t('planner.steps.scopeUser', 'User')}</Badge>
                        ) : null}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {e.owner
                          ? t('planner.steps.ownedLine', 'Only in {{value0}} · {{value1}}', {
                              value0: e.owner,
                              value1: e.step.description
                            })
                          : e.step.description}
                      </span>
                    </button>
                    <span className="absolute top-1.5 right-1.5 opacity-0 group-focus-within/step:opacity-100 group-hover/step:opacity-100">
                      <Button
                        type="button"
                        variant="ghost-muted-destructive"
                        size="icon-xs"
                        aria-label={t('planner.steps.deleteNamed', 'Delete {{value0}}', {
                          value0: e.step.id
                        })}
                        onClick={() => onDelete(e)}
                      >
                        <Trash2 />
                      </Button>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </ScrollArea>
      )}
    </div>
  )
}
