import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanSummary } from '../../../../../shared/planner/plan-list'
import { EditPlanDialog } from './EditPlanDialog'
import { planEditState } from './edit-plan-flow'
import type { PlanCard } from './plan-board'
import { planLabel } from './plan-label'

/** The shown plan at a glance; null `plan` is the group of tasks outside any plan. */
export function PlanHeader({
  plan,
  cards,
  execute,
  onDeletePlan,
  onPlanEdited
}: {
  execute?: React.ReactNode
  plan: PlanSummary | null
  cards: readonly PlanCard[]
  onDeletePlan: () => void
  onPlanEdited: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [editOpen, setEditOpen] = useState(false)
  const editState = plan ? planEditState(plan, cards) : null
  const done = cards.filter((c) => c.column === 'done').length
  const ready = cards.filter((c) => c.column === 'ready').length
  const needsYou = cards.filter((c) => c.column === 'waiting').length
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-(--rail-page-gutter) py-2.5">
      <div className="flex min-w-0 max-w-full flex-col">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2
            className={`min-w-0 truncate text-sm font-semibold ${plan && planLabel(plan) === plan.plan_id ? 'font-mono' : ''}`}
          >
            {plan ? planLabel(plan) : t('planner.planBoard.noPlanTitle', 'Tasks outside any plan')}
          </h2>
          {plan && planLabel(plan) !== plan.plan_id ? (
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{plan.plan_id}</span>
          ) : null}
        </div>
        {plan && (plan.description ?? '') !== '' ? (
          <p className="line-clamp-2 min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {plan.description}
          </p>
        ) : null}
      </div>
      {plan ? (
        <>
          <Badge
            variant="outline"
            title={
              plan.open
                ? t('planner.board.planOpenHelp', 'You can still add and edit tasks.')
                : t(
                    'planner.board.planSealedHelp',
                    'Built from a plan file: its tasks and links are fixed.'
                  )
            }
          >
            {plan.open
              ? t('planner.board.planOpen', 'open')
              : t('planner.board.planSealed', 'sealed')}
          </Badge>
          <Badge
            variant="outline"
            title={
              plan.open
                ? editState?.hitlLocked
                  ? editState.reason
                  : undefined
                : t(
                    'planner.board.hitlLockedSealed',
                    'Human in the loop is fixed: this plan was built from a plan file.'
                  )
            }
          >
            {plan.hitl
              ? t('planner.board.hitl', 'human in the loop')
              : t('planner.board.noHitl', 'no human in the loop')}
          </Badge>
        </>
      ) : null}
      <div className="flex items-center gap-2">
        <progress
          className="h-1.5 w-28 overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-status-success [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-status-success"
          value={done}
          max={Math.max(cards.length, 1)}
          aria-label={t('planner.planBoard.progress', 'Tasks finished')}
        />
        <span className="text-xs tabular-nums text-muted-foreground">
          {done}/{cards.length}
        </span>
      </div>
      <span className="text-xs text-muted-foreground">
        {t('planner.planBoard.counts', 'Ready: {{value0}} · Needs you: {{value1}}', {
          value0: ready,
          value1: needsYou
        })}
      </span>
      {plan ? (
        <div className="ml-auto flex items-center gap-1.5">
          {execute}
          {plan.open ? (
            <Button
              type="button"
              variant="outline"
              size="toolbar"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="size-3.5" aria-hidden />
              {t('planner.board.editPlan', 'Edit plan')}
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">{editState?.reason}</p>
          )}
          <Button type="button" variant="outline" size="toolbar" onClick={onDeletePlan}>
            <Trash2 className="size-3.5" aria-hidden />
            {t('planner.board.deletePlan', 'Delete plan')}
          </Button>
        </div>
      ) : null}
      {plan ? (
        <EditPlanDialog
          plan={plan}
          cards={cards}
          open={editOpen}
          onOpenChange={setEditOpen}
          onSaved={onPlanEdited}
        />
      ) : null}
    </div>
  )
}
