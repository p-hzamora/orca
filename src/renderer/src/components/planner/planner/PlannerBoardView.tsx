import { useMemo, useState, useTransition } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { PlannerPanelEmpty } from '../panels/PlannerPanelEmpty'
import { COLUMNS, nextUp, progress, type Card, type NextAction } from './board'
import { BoardColumn } from './BoardColumn'
import { BoardToolbar } from './BoardToolbar'
import { DeletePlan } from './DeletePlan'
import { EditPlan } from './EditPlan'
import { editEligibility } from './edit'
import { ExecutePlan } from './ExecutePlan'
import { toInstructions, type Instructions } from './execute'
import { plannerFlows } from './flows'
import { NewPlanForm } from './NewPlanForm'
import { PlanHeader } from './PlanHeader'
import { TaskDrawer } from './TaskDrawer'
import { useBoard } from './use-board'
import { useBoardCards } from './use-board-cards'

type Translate = ReturnType<typeof useTranslate>

function nextText(actions: readonly NextAction[], finished: boolean, t: Translate): string {
  if (actions.length === 0) {
    return finished
      ? t('planner.board.nextFinished', 'the plan is finished')
      : t('planner.board.nextWait', 'wait for running tasks')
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

export function PlannerBoardView(): React.JSX.Element {
  const t = useTranslate()
  const board = useBoard()
  const { list, plan: planQuery, events, instructions: rawInstructions, selectedId } = board
  const plans = list.data?.plans ?? []
  const plan = planQuery.data
  const [search, setSearch] = useState('')
  const [, startTransition] = useTransition()
  const [searchInput, setSearchInput] = useState('')
  const [instancePath, setInstancePath] = useState<string | null>(null)
  const [grouped, setGrouped] = useState(false)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const view = useBoardCards({ plan, instancePath, search })
  const nested = view.instanceList.length > 1
  const planEvents = events.data?.events
  const eligibility = plan && planEvents ? editEligibility(planEvents, plan) : null
  const parsed = useMemo<{ instructions?: Instructions; error?: string }>(() => {
    if (rawInstructions.data === undefined) {
      return {}
    }
    try {
      return { instructions: toInstructions(rawInstructions.data) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  }, [rawInstructions.data])
  const openCard: Card | undefined = view.all.find((c) => c.key === openKey)

  const pick = (id: string): void => {
    board.select(id)
    setOpenKey(null)
    setInstancePath(null)
  }

  const loadError = list.error ?? planQuery.error
  const firstLoad = list.data === undefined && list.error === undefined

  return (
    <section
      aria-label={t('planner.board.title', 'Planner board')}
      aria-busy={firstLoad}
      className="flex min-h-0 flex-1 flex-col"
    >
      <BoardToolbar
        plans={plans}
        selectedId={selectedId}
        onSelectPlan={pick}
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
        onNewPlan={() => setCreating(true)}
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
          <span className="sr-only">{t('planner.board.loading', 'Loading plans')}</span>
        </div>
      ) : null}
      {list.data !== undefined && plans.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3">
          <PlannerPanelEmpty
            title={t('planner.board.emptyTitle', 'No plans yet')}
            body={t('planner.board.emptyBody', 'Create a plan to see its board.')}
          />
          <Button type="button" size="sm" onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            {t('planner.board.newPlan', 'New plan')}
          </Button>
        </div>
      ) : null}
      {plan ? (
        <>
          <PlanHeader
            plan={plan}
            eligibility={eligibility}
            progress={progress(plan)}
            next={nextText(nextUp(plan), plan.next_step === 'review', t)}
            onEdit={() => setEditing(true)}
            onDelete={() => setDeleting(true)}
            execute={
              <ExecutePlan
                key={plan.id}
                plan={plan}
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
                    instances={plan.instances}
                    openKey={openKey}
                    onOpen={(card) => setOpenKey(card.key)}
                  />
                )
              })}
            </div>
          </div>
        </>
      ) : null}
      <NewPlanForm
        open={creating}
        taken={plans.map((p) => p.id)}
        onOpenChange={setCreating}
        onCreated={(id) => {
          pick(id)
          void list.refetch()
        }}
      />
      {plan && plan.workflow !== null ? (
        <EditPlan
          plan={plan}
          open={editing}
          onOpenChange={setEditing}
          onEdit={(original, edited) => plannerFlows.edit(original, edited)}
          onSaved={() => void board.refetchAll()}
        />
      ) : null}
      {plan ? (
        <DeletePlan
          id={plan.id}
          open={deleting}
          onOpenChange={setDeleting}
          onDeleted={() => {
            setOpenKey(null)
            void board.refetchAll()
          }}
        />
      ) : null}
      {plan && openCard ? (
        <TaskDrawer
          plan={plan}
          card={openCard}
          events={planEvents ?? []}
          onClose={() => setOpenKey(null)}
          onChanged={board.refetchAll}
        />
      ) : null}
    </section>
  )
}
