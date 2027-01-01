import { errorMessage } from '#shared/errors/error-message'
import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { refreshPlanBindings } from '../lib/plan-bindings'
import { toastOk } from '../lib/toasts'
import { planLinksFromJson } from '../domain/link-view'
import { DeletePlanDialog } from './DeletePlanDialog'
import { toInstructions } from './execute'
import { ExecutePlan } from './ExecutePlan'
import { plannerFlows } from './flows'
import { NewPlanForm } from './NewPlanForm'
import { NewTaskForm } from './NewTaskForm'
import { PlanBoard } from './PlanBoard'
import { PlanBoardEmpty } from './PlanBoardEmpty'
import { planCards } from './plan-board'
import { PlanHeader } from './PlanHeader'
import { PlanBoardToolbar } from './PlanBoardToolbar'
import { PlanWorkspacePicker } from './PlanWorkspacePicker'
import { StopPlan } from './StopPlan'
import { TaskCardDialogs, type TaskCardAction } from './TaskCardDialogs'
import { usePlanBoardMode } from './use-plan-board-mode'
import type { BoardState } from './use-board'

/** The shown plan as its tasks; opening a task shows its steps. */
export function PlanBoardView({ board }: { board: BoardState }): React.JSX.Element {
  const t = useTranslate()
  const [mode, setMode] = usePlanBoardMode()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [creatingPlan, setCreatingPlan] = useState(false)
  const [deletingPlan, setDeletingPlan] = useState(false)
  const [taskAction, setTaskAction] = useState<TaskCardAction | null>(null)
  const { list, selectedPlanId, tasksInPlan } = board
  const plan = selectedPlanId ? board.plan.data : undefined
  const summary = board.plans.find((p) => p.plan_id === selectedPlanId) ?? null
  const openPlanId = summary?.open ? summary.plan_id : null

  const cards = useMemo(() => planCards(plan, tasksInPlan), [plan, tasksInPlan])
  const projects = useMemo(() => [...new Set(cards.flatMap((c) => c.project ?? []))], [cards])
  const links = useMemo(() => planLinksFromJson(plan?.links ?? []), [plan])
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return needle === ''
      ? cards
      : cards.filter((c) =>
          `${c.id} ${c.ticket?.key ?? ''} ${c.request}`.toLowerCase().includes(needle)
        )
  }, [cards, search])

  const rawInstructions = board.instructions
  const parsed = useMemo(() => {
    if (rawInstructions.data === undefined) {
      return {}
    }
    try {
      return { instructions: toInstructions(rawInstructions.data) }
    } catch (error) {
      return { error: errorMessage(error) }
    }
  }, [rawInstructions.data])

  const running = tasksInPlan.reduce((sum, task) => sum + task.workers, 0)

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
      <PlanBoardToolbar
        board={board}
        mode={mode}
        onMode={setMode}
        onSearch={setSearch}
        onNewPlan={() => setCreatingPlan(true)}
        onNewTask={openPlanId === null ? undefined : () => setCreating(true)}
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
      {!firstLoad && (summary || cards.length > 0) ? (
        <>
          <PlanHeader
            plan={summary}
            cards={cards}
            onDeletePlan={() => setDeletingPlan(true)}
            onPlanEdited={() => void board.refetchAll()}
            workspace={
              selectedPlanId ? (
                <PlanWorkspacePicker key={selectedPlanId} planId={selectedPlanId} />
              ) : null
            }
            running={running}
            execute={
              selectedPlanId ? (
                <ExecutePlan
                  key={selectedPlanId}
                  planId={selectedPlanId}
                  agents={{
                    coordinator: summary?.coordinator ?? null,
                    worker: summary?.worker ?? null
                  }}
                  projects={projects}
                  instructions={parsed.instructions}
                  instructionsError={parsed.error ?? rawInstructions.error?.message}
                  flows={plannerFlows}
                  onFinished={() => void board.refetchAll()}
                />
              ) : null
            }
            stop={
              summary ? (
                <StopPlan
                  key={summary.plan_id}
                  planId={summary.plan_id}
                  stopped={summary.stopped === true}
                  finished={summary.finished_count === summary.task_count}
                  running={running}
                  flows={plannerFlows}
                  onChanged={() => void board.refetchAll()}
                />
              ) : null
            }
          />
          {cards.length > 0 ? (
            <PlanBoard
              mode={mode}
              cards={visible}
              links={links}
              onOpen={board.openTask}
              onEdit={(taskId) => setTaskAction({ kind: 'edit', taskId })}
              onDelete={(taskId) => setTaskAction({ kind: 'delete', taskId })}
            />
          ) : null}
        </>
      ) : null}
      {empty ? (
        <PlanBoardEmpty
          hasPlan={summary !== null}
          onNewPlan={() => setCreatingPlan(true)}
          onNewTask={openPlanId === null ? undefined : () => setCreating(true)}
        />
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
            void refreshPlanBindings()
            void board.refetchAll()
          }}
        />
      ) : null}
      <TaskCardDialogs
        action={taskAction}
        tasks={tasksInPlan}
        onClose={() => setTaskAction(null)}
        onChanged={() => void board.refetchAll()}
      />
      <NewPlanForm
        open={creatingPlan}
        taken={board.plans.map((p) => p.plan_id)}
        onOpenChange={setCreatingPlan}
        onCreated={(planId) => {
          board.selectPlan(planId)
          void board.refetchAll()
        }}
      />
      {openPlanId !== null ? (
        <NewTaskForm
          open={creating}
          planId={openPlanId}
          taken={(list.data?.tasks ?? []).map((p) => p.id)}
          onOpenChange={setCreating}
          onCreated={(created) => {
            appStoreActions.visitPlanner({ planId: created.planId, taskId: created.taskId })
            void board.refetchAll()
          }}
        />
      ) : null}
    </section>
  )
}
