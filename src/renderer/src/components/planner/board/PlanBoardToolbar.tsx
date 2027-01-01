import { useRef, useState, useTransition } from 'react'
import { Columns3, FolderPlus, GitFork, Plus, Search } from 'lucide-react'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { RailPageToolbar } from '@/components/rail-page/RailPageToolbar'
import { Button } from '@/components/ui/button'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanBoardMode } from './PlanBoard'
import { PlanPicker } from './PlanPicker'
import type { BoardState } from './use-board'

/** Which plan, how it is drawn, the task search and the New buttons. */
export function PlanBoardToolbar({
  board,
  mode,
  onMode,
  onSearch,
  onNewPlan,
  onNewTask
}: {
  board: BoardState
  mode: PlanBoardMode
  onMode: (mode: PlanBoardMode) => void
  onSearch: (text: string) => void
  onNewPlan: () => void
  /** Undefined while no open plan is shown. */
  onNewTask: (() => void) | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [searchInput, setSearchInput] = useState('')
  const [, startTransition] = useTransition()
  return (
    <RailPageToolbar
      start={
        <PlanPicker
          plans={board.plans}
          selectedPlanId={board.selectedPlanId}
          hasOrphans={board.hasOrphans}
          onSelect={board.selectPlan}
        />
      }
      end={
        <>
          <div
            role="group"
            aria-label={t('planner.planBoard.viewLabel', 'Plan view')}
            className="flex items-center gap-1"
          >
            <Button
              type="button"
              variant={mode === 'board' ? 'secondary' : 'outline'}
              size="toolbar"
              aria-pressed={mode === 'board'}
              onClick={() => onMode('board')}
            >
              <Columns3 className="size-3.5" aria-hidden />
              {t('planner.planBoard.viewBoard', 'Board')}
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant={mode === 'graph' ? 'secondary' : 'outline'}
                  size="toolbar"
                  aria-pressed={mode === 'graph'}
                  onClick={() => onMode('graph')}
                >
                  <GitFork className="size-3.5" aria-hidden />
                  {t('planner.planBoard.viewGraph', 'Graph')}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">
                <span className="flex items-center gap-2">
                  {t('planner.planBoard.toggleGraph', 'Toggle graph')}
                  <ShortcutKeyCombo
                    keys={[navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl', 'G']}
                    size="compact"
                  />
                </span>
              </TooltipContent>
            </Tooltip>
          </div>
          <RailPageSearch inputRef={inputRef} hasValue={searchInput !== ''} focusTarget="page">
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
                value={searchInput}
                aria-label={t('planner.planBoard.search', 'Search tasks')}
                placeholder={t('planner.board.searchPlaceholder', 'Search...')}
                density="compact"
                surface="background"
                inset="leadingIcon"
                adornment="shortcut"
                onChange={(event) => {
                  const value = event.target.value
                  setSearchInput(value)
                  startTransition(() => onSearch(value))
                }}
              />
            </div>
          </RailPageSearch>
          <Button type="button" variant="outline" size="toolbar" onClick={onNewPlan}>
            <FolderPlus className="size-3.5" aria-hidden />
            {t('planner.newPlan.title', 'New plan')}
          </Button>
          <Button
            type="button"
            size="toolbar"
            disabled={onNewTask === undefined}
            onClick={onNewTask}
          >
            <Plus className="size-3.5" aria-hidden />
            {t('planner.board.newTask', 'New task')}
          </Button>
        </>
      }
    />
  )
}
