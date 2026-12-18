import { useRef } from 'react'
import { Columns3, Plus, Rows3, Search } from 'lucide-react'
import { RailPageFilterPill } from '@/components/rail-page/RailPageFilterPill'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { RailPageToolbar } from '@/components/rail-page/RailPageToolbar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskSummary } from '../../../../../shared/planner/planner-types'
import type { Instance } from './board'
import { TaskPicker } from './TaskPicker'

const ALL = '*'

export function BoardToolbar({
  planPicker,
  tasks,
  selectedId,
  onSelectTask,
  search,
  onSearch,
  instances,
  instancePath,
  onInstancePath,
  grouped,
  onGrouped,
  onNewTask
}: {
  planPicker: React.ReactNode
  tasks: readonly TaskSummary[]
  selectedId: string | null
  onSelectTask: (id: string) => void
  search: string
  onSearch: (value: string) => void
  instances: readonly Instance[]
  instancePath: string | null
  onInstancePath: (path: string | null) => void
  grouped: boolean
  onGrouped: (value: boolean) => void
  /** Absent when the shown plan takes no more tasks. */
  onNewTask?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const inputRef = useRef<HTMLInputElement>(null)
  const nested = instances.length > 1
  const topLevel = t('planner.board.topLevel', 'top level')
  return (
    <RailPageToolbar
      start={
        <div className="flex items-center gap-1.5">
          {planPicker}
          <TaskPicker tasks={tasks} selectedId={selectedId} onSelect={onSelectTask} />
          {instancePath !== null ? (
            <RailPageFilterPill
              label={t('planner.board.instance', 'Instance')}
              value={instancePath || topLevel}
              onClear={() => onInstancePath(null)}
            />
          ) : null}
        </div>
      }
      end={
        <>
          {nested ? (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="toolbar"
                    aria-label={t('planner.board.filterInstance', 'Filter by instance')}
                  >
                    <Columns3 className="size-3.5" aria-hidden />
                    {t('planner.board.instances', 'Instances')}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <div className="scrollbar-sleek max-h-80 overflow-y-auto">
                    <DropdownMenuRadioGroup
                      value={instancePath ?? ALL}
                      onValueChange={(v) => onInstancePath(v === ALL ? null : v)}
                    >
                      <DropdownMenuRadioItem value={ALL}>
                        {t('planner.board.allInstances', 'All')}
                      </DropdownMenuRadioItem>
                      {instances.map((i) => (
                        <DropdownMenuRadioItem key={i.path} value={i.path}>
                          <span className="font-mono">{i.path || topLevel}</span>
                          <span className="ml-3 text-xs text-muted-foreground">
                            {i.ref} · {i.done}/{i.total}
                          </span>
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                type="button"
                variant={grouped ? 'secondary' : 'outline'}
                size="toolbar"
                aria-pressed={grouped}
                onClick={() => onGrouped(!grouped)}
              >
                <Rows3 className="size-3.5" aria-hidden />
                {t('planner.board.groupByInstance', 'Group by instance')}
              </Button>
            </>
          ) : null}
          <RailPageSearch inputRef={inputRef} hasValue={search !== ''} focusTarget="page">
            <div className="relative w-full">
              <Search
                aria-hidden
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                ref={inputRef}
                type="text"
                autoComplete="off"
                data-rail-page-focus-target=""
                value={search}
                aria-label={t('planner.board.search', 'Search steps')}
                placeholder={t('planner.board.searchPlaceholder', 'Search...')}
                density="compact"
                surface="background"
                inset="leadingIcon"
                adornment="shortcut"
                onChange={(event) => onSearch(event.target.value)}
              />
            </div>
          </RailPageSearch>
          <Button type="button" size="toolbar" disabled={!onNewTask} onClick={onNewTask}>
            <Plus className="size-3.5" aria-hidden />
            {t('planner.board.newTask', 'New task')}
          </Button>
        </>
      }
    />
  )
}
