import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { openPlannerAt } from '../lib/planner-landing'
import { useBoundPlan } from '../lib/plan-bindings'
import { PlannerIcon } from './PlannerIcon'

/** Workspace-card mark for a workspace that coordinates a Planner plan; opens the Planner tab. */
export function PlannerPlanBadge({ worktreeId }: { worktreeId: string }): React.JSX.Element | null {
  const t = useTranslate()
  const plan = useBoundPlan(worktreeId)
  if (!plan) {
    return null
  }
  const label = t('planner.planBadge.label', 'Coordinates plan {{value0}}', { value0: plan })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          data-worktree-card-planner-plan=""
          // Why: the card activates on pointerdown; this mark opens the Planner instead.
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            appStoreActions.visitPlanner({ planId: plan, taskId: null })
            openPlannerAt('planner')
          }}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PlannerIcon className="size-3" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
