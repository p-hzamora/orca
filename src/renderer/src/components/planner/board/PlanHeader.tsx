import { Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanSummary } from '../../../../../shared/planner/plan-list'
import type { PlanCard } from './plan-board'

/** The shown plan at a glance; null `plan` is the group of tasks outside any plan. */
export function PlanHeader({
  plan,
  cards,
  execute,
  onDeletePlan
}: {
  execute?: React.ReactNode
  plan: PlanSummary | null
  cards: readonly PlanCard[]
  onDeletePlan: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const done = cards.filter((c) => c.column === 'done').length
  const ready = cards.filter((c) => c.column === 'ready').length
  const needsYou = cards.filter((c) => c.column === 'waiting').length
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-(--rail-page-gutter) py-2.5">
      <h2 className="min-w-0 truncate font-mono text-sm font-semibold">
        {plan ? plan.plan_id : t('planner.planBoard.noPlanTitle', 'Tasks outside any plan')}
      </h2>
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
            title={t('planner.board.hitlFixed', 'Chosen when the plan is created.')}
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
          <Button type="button" variant="outline" size="toolbar" onClick={onDeletePlan}>
            <Trash2 className="size-3.5" aria-hidden />
            {t('planner.board.deletePlan', 'Delete plan')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
