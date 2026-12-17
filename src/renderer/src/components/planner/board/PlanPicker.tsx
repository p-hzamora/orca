import { ChevronDown } from 'lucide-react'
import { useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanSummary } from '../../../../../shared/planner/plan-list'

// Radix radio values are strings; the empty string stands for the group of tasks outside any plan.
const NO_PLAN = ''

export function PlanPicker({
  plans,
  selectedPlanId,
  hasOrphans,
  onSelect
}: {
  plans: readonly PlanSummary[]
  selectedPlanId: string | null
  hasOrphans: boolean
  onSelect: (planId: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const noPlansId = useId()
  const [open, setOpen] = useState(false)
  const empty = plans.length === 0 && !hasOrphans
  const noPlan = t('planner.board.noPlan', 'No plan')
  return (
    <div className="flex items-center gap-1.5">
      <DropdownMenu open={open && !empty} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            aria-label={t('planner.board.plans', 'Plans')}
            aria-disabled={empty || undefined}
            aria-describedby={empty ? noPlansId : undefined}
          >
            <span className="max-w-48 truncate font-mono">{selectedPlanId ?? noPlan}</span>
            <ChevronDown className="size-3.5" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <div className="scrollbar-sleek max-h-80 overflow-y-auto">
            <DropdownMenuRadioGroup
              value={selectedPlanId ?? NO_PLAN}
              onValueChange={(value) => onSelect(value === NO_PLAN ? null : value)}
            >
              {plans.map((plan) => (
                <DropdownMenuRadioItem key={plan.plan_id} value={plan.plan_id}>
                  <span className="font-mono">{plan.plan_id}</span>
                  <span className="ml-3 text-xs tabular-nums text-muted-foreground">
                    {plan.finished_count}/{plan.task_count}
                  </span>
                  <Badge variant="outline" className="ml-2">
                    {plan.open
                      ? t('planner.board.planOpen', 'open')
                      : t('planner.board.planSealed', 'sealed')}
                  </Badge>
                </DropdownMenuRadioItem>
              ))}
              {hasOrphans ? (
                <DropdownMenuRadioItem value={NO_PLAN}>{noPlan}</DropdownMenuRadioItem>
              ) : null}
            </DropdownMenuRadioGroup>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      {empty ? (
        <span id={noPlansId} className="text-xs text-muted-foreground">
          {t('planner.board.noPlans', 'No plans')}
        </span>
      ) : null}
    </div>
  )
}
