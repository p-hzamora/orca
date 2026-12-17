import { useMemo, useRef, useState, useTransition } from 'react'
import { Columns3, GitFork, Plus, Search } from 'lucide-react'
import { RailPageSearch } from '@/components/rail-page/RailPageSearch'
import { RailPageToolbar } from '@/components/rail-page/RailPageToolbar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { toastOk } from '../lib/toasts'
import { PlannerPanelEmpty } from '../ui/PlannerPanelEmpty'
import { planLinksFromJson } from '../plan-view/link-view'
import { DeletePlanDialog } from './DeletePlanDialog'
import { NewTaskForm } from './NewTaskForm'
import { PlanBoard, type PlanBoardMode } from './PlanBoard'
import { planCards } from './plan-board'
import { PlanHeader } from './PlanHeader'
import { PlanPicker } from './PlanPicker'
import type { BoardState } from './use-board'

/** The shown plan as its tasks; opening a task shows its steps. */
export function PlanBoardView({
  board,
  renderPlanPanel
}: {
  board: BoardState
  renderPlanPanel(planId: string): React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<PlanBoardMode>('board')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [, startTransition] = useTransition()
  const [creating, setCreating] = useState(false)
  const [deletingPlan, setDeletingPlan] = useState(false)
  const { list, selectedPlanId, tasksInPlan } = board
  const plan = selectedPlanId ? board.plan.data : undefined
  const summary = board.plans.find((p) => p.plan_id === selectedPlanId) ?? null

  const cards = useMemo(() => planCards(plan, tasksInPlan), [plan, tasksInPlan])
  const links = useMemo(() => planLinksFromJson(plan?.links ?? []), [plan])
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return needle === ''
      ? cards
      : cards.filter((c) => `${c.id} ${c.request}`.toLowerCase().includes(needle))
  }, [cards, search])

  const loadError = list.error ?? (selectedPlanId ? board.plan.error : undefined)
  const firstLoad =
    (list.data === undefined && list.error === undefined) ||
    (selectedPlanId !== null && board.plan.data === undefined && board.plan.error === undefined)
  const empty = list.data !== undefined && cards.length === 0 && !firstLoad

  return (
    <section
      aria-label={t('planner.planBoard.title', 'Plan board')}
      aria-busy={firstLoad}
      className="flex min-h-0 flex-1 flex-col"
    >
      <RailPageToolbar
        start={
          <PlanPicker
            plans={board.plans}
            selectedPlanId={selectedPlanId}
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
                onClick={() => setMode('board')}
              >
                <Columns3 className="size-3.5" aria-hidden />
                {t('planner.planBoard.viewBoard', 'Board')}
              </Button>
              <Button
                type="button"
                variant={mode === 'graph' ? 'secondary' : 'outline'}
                size="toolbar"
                aria-pressed={mode === 'graph'}
                onClick={() => setMode('graph')}
              >
                <GitFork className="size-3.5" aria-hidden />
                {t('planner.planBoard.viewGraph', 'Graph')}
              </Button>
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
                    startTransition(() => setSearch(value))
                  }}
                />
              </div>
            </RailPageSearch>
            <Button type="button" size="toolbar" onClick={() => setCreating(true)}>
              <Plus className="size-3.5" aria-hidden />
              {t('planner.board.newTask', 'New task')}
            </Button>
          </>
        }
      />
      {loadError ? (
        <div
          role="alert"
          className="flex flex-col gap-0.5 px-(--rail-page-gutter) py-3 text-xs text-destructive"
        >
          <p>{loadError.message}</p>
          {(loadError.next_steps ?? []).map((step) => (
            <p key={step} className="text-muted-foreground">
              {step}
            </p>
          ))}
        </div>
      ) : null}
      {firstLoad && !loadError ? (
        <div role="status" className="flex flex-col gap-2 px-(--rail-page-gutter) py-4">
          <div className="h-4 w-48 animate-pulse rounded bg-muted/70" />
          <div className="h-3 w-80 animate-pulse rounded bg-muted/50" />
          <span className="sr-only">{t('planner.planBoard.loading', 'Loading plan')}</span>
        </div>
      ) : null}
      {empty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <PlannerPanelEmpty
            title={t('planner.board.emptyTitle', 'No tasks yet')}
            body={t('planner.planBoard.emptyBody', 'Create a task or a plan to see it here.')}
          />
          <Button type="button" size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            {t('planner.board.newTask', 'New task')}
          </Button>
        </div>
      ) : null}
      {!firstLoad && cards.length > 0 ? (
        <>
          <PlanHeader plan={summary} cards={cards} onDeletePlan={() => setDeletingPlan(true)} />
          {selectedPlanId ? renderPlanPanel(selectedPlanId) : null}
          <PlanBoard mode={mode} cards={visible} links={links} onOpen={board.openTask} />
        </>
      ) : null}
      {selectedPlanId ? (
        <DeletePlanDialog
          planId={selectedPlanId}
          open={deletingPlan}
          onOpenChange={(open) => {
            setDeletingPlan(open)
            if (!open) {
              void board.refetchAll()
            }
          }}
          onDeleted={() => {
            setDeletingPlan(false)
            toastOk(t('planner.board.deleteDone', 'Plan deleted'))
            void board.refetchAll()
          }}
        />
      ) : null}
      <NewTaskForm
        open={creating}
        taken={(list.data?.tasks ?? []).map((p) => p.id)}
        onOpenChange={setCreating}
        onCreated={(created) => {
          board.selectPlan(created.planId)
          board.openTask(created.taskId)
          void board.refetchAll()
        }}
      />
    </section>
  )
}
