import { useId, useMemo, useState, useTransition } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { toastOk } from '../lib/toasts'
import { PlannerPanelEmpty } from '../ui/PlannerPanelEmpty'
import { COLUMNS, nextUp, progress, type Card, type NextAction } from './board'
import { BoardColumn } from './BoardColumn'
import { BoardToolbar } from './BoardToolbar'
import { DeletePlanDialog } from './DeletePlanDialog'
import { EditTaskDialog } from './EditTaskDialog'
import { ExecuteTask } from './ExecuteTask'
import { instructionsForTask, toInstructions, type Instructions } from './execute'
import { plannerFlows } from './flows'
import { NewTaskForm } from './NewTaskForm'
import { TaskActionReasons, TaskActions } from './TaskActions'
import { TaskHeader } from './TaskHeader'
import { StepDrawer } from './StepDrawer'
import type { BoardState } from './use-board'
import { useBoardCards } from './use-board-cards'
import { useEditGate } from './use-edit-gate'

type Translate = ReturnType<typeof useTranslate>

function nextText(actions: readonly NextAction[], finished: boolean, t: Translate): string {
  if (actions.length === 0) {
    return finished
      ? t('planner.board.nextFinished', 'the task is finished')
      : t('planner.board.nextWait', 'wait for running steps')
  }
  return actions
    .map((a) => {
      switch (a.kind) {
        case 'dispatch':
          return t('planner.board.nextDispatch', 'dispatch {{value0}}', { value0: a.key })
        case 'retry':
          return t('planner.board.nextRetry', 'retry {{value0}}', { value0: a.key })
        case 'approve':
          return t('planner.board.nextApprove', 'approve “{{value0}}”', { value0: a.label })
        case 'decide':
          return t('planner.board.nextDecide', 'decide “{{value0}}”', { value0: a.label })
      }
    })
    .join(' · ')
}

/** One task of the shown plan as its steps and gates; Back returns to the plan's tasks. */
export function PlannerBoardView({
  board,
  onBack
}: {
  board: BoardState
  onBack: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { list, task: taskQuery, events, instructions: rawInstructions, selectedId } = board
  const tasks = list.data?.tasks ?? []
  const task = taskQuery.data
  const actionIds = useId()
  const { gate: editGate, remember } = useEditGate(task)
  const [editing, setEditing] = useState(false)
  const [deletingPlan, setDeletingPlan] = useState(false)
  const [search, setSearch] = useState('')
  const [, startTransition] = useTransition()
  const [searchInput, setSearchInput] = useState('')
  const [instancePath, setInstancePath] = useState<string | null>(null)
  const [grouped, setGrouped] = useState(false)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const view = useBoardCards({ task, instancePath, search })
  const nested = view.instanceList.length > 1
  const taskEvents = events.data?.events
  const parsed = useMemo<{ instructions?: Instructions; error?: string }>(() => {
    if (rawInstructions.data === undefined) {
      return {}
    }
    try {
      return task
        ? { instructions: instructionsForTask(toInstructions(rawInstructions.data), task.id) }
        : {}
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }, [rawInstructions.data, task])
  const openCard: Card | undefined = view.all.find((c) => c.key === openKey)

  const pick = (id: string): void => {
    board.select(id)
    setOpenKey(null)
    setInstancePath(null)
  }

  const loadError = list.error ?? taskQuery.error
  const firstLoad = list.data === undefined && list.error === undefined

  return (
    <section
      aria-label={t('planner.board.title', 'Planner board')}
      aria-busy={firstLoad}
      className="flex min-h-0 flex-1 flex-col"
    >
      <BoardToolbar
        planPicker={
          <Button type="button" variant="ghost" size="toolbar" onClick={onBack}>
            <ArrowLeft className="size-3.5" aria-hidden />
            <span className="max-w-48 truncate font-mono">
              {board.selectedPlanId ?? t('planner.board.noPlan', 'No plan')}
            </span>
            <span className="sr-only">{t('planner.planBoard.back', 'Back to the plan')}</span>
          </Button>
        }
        tasks={board.tasksInPlan}
        selectedId={selectedId}
        onSelectTask={pick}
        search={searchInput}
        onSearch={(value) => {
          setSearchInput(value)
          startTransition(() => setSearch(value))
        }}
        instances={view.instanceList}
        instancePath={instancePath}
        onInstancePath={setInstancePath}
        grouped={grouped && nested}
        onGrouped={setGrouped}
        onNewTask={() => setCreating(true)}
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
      {firstLoad ? (
        <div role="status" className="flex flex-col gap-2 px-(--rail-page-gutter) py-4">
          <div className="h-4 w-48 animate-pulse rounded bg-muted/70" />
          <div className="h-3 w-80 animate-pulse rounded bg-muted/50" />
          <span className="sr-only">{t('planner.board.loading', 'Loading tasks')}</span>
        </div>
      ) : null}
      {list.data !== undefined && tasks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <PlannerPanelEmpty
            title={t('planner.board.emptyTitle', 'No tasks yet')}
            body={t('planner.board.emptyBody', 'Create a task to see its board.')}
          />
          <Button type="button" size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            {t('planner.board.newTask', 'New task')}
          </Button>
        </div>
      ) : null}
      {task ? (
        <>
          <TaskHeader
            task={task}
            progress={progress(task)}
            next={nextText(nextUp(task), task.next_step === 'review', t)}
            actions={
              <TaskActions
                task={task}
                editGate={editGate}
                ids={actionIds}
                onEdit={() => setEditing(true)}
                onDeletePlan={() => setDeletingPlan(true)}
              />
            }
            reasons={<TaskActionReasons task={task} editGate={editGate} ids={actionIds} />}
            execute={
              <ExecuteTask
                key={task.id}
                task={task}
                planId={board.planId}
                instructions={parsed.instructions}
                instructionsError={parsed.error ?? rawInstructions.error?.message}
                flows={plannerFlows}
                onFinished={() => void board.refetchAll()}
              />
            }
          />
          <div className="min-h-0 flex-1 scrollbar-sleek overflow-auto p-(--rail-page-gutter)">
            <div className="grid min-h-0 min-w-[1000px] grid-cols-6 gap-2.5">
              {COLUMNS.map((column) => {
                const inColumn = view.byColumn.get(column.id) ?? []
                return (
                  <BoardColumn
                    key={column.id}
                    column={column}
                    cards={inColumn}
                    groups={grouped && nested ? view.groupColumn(column.id) : null}
                    instances={task.instances}
                    openKey={openKey}
                    onOpen={(card) => setOpenKey(card.key)}
                  />
                )
              })}
            </div>
          </div>
        </>
      ) : null}
      {task ? (
        <EditTaskDialog
          task={task}
          open={editing}
          onOpenChange={setEditing}
          onSaved={(result) => {
            setEditing(false)
            toastOk(
              result.outcome === 'unchanged'
                ? t('planner.board.editUnchanged', 'No changes')
                : t('planner.board.editSaved', 'Task updated')
            )
            void board.refetchAll()
          }}
          onRefused={(refusal) => {
            remember(refusal)
            void board.refetchAll()
          }}
        />
      ) : null}
      {task?.plan_id ? (
        <DeletePlanDialog
          planId={task.plan_id}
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
            onBack()
            void board.refetchAll()
          }}
        />
      ) : null}
      <NewTaskForm
        open={creating}
        taken={tasks.map((p) => p.id)}
        onOpenChange={setCreating}
        onCreated={(created) => {
          board.selectPlan(created.planId)
          board.openTask(created.taskId)
          setOpenKey(null)
          setInstancePath(null)
          void board.refetchAll()
        }}
      />
      {task && openCard ? (
        <StepDrawer
          task={task}
          card={openCard}
          events={taskEvents ?? []}
          onClose={() => setOpenKey(null)}
          onChanged={board.refetchAll}
        />
      ) : null}
    </section>
  )
}
