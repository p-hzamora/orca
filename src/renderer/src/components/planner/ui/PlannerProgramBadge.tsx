import { Workflow } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useBoundProgram } from '../lib/program-bindings'

/** Workspace-card mark for a workspace that coordinates a Planner program; opens the Planner. */
export function PlannerProgramBadge({
  worktreeId
}: {
  worktreeId: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const program = useBoundProgram(worktreeId)
  if (!program) {
    return null
  }
  const label = t('planner.programBadge.label', 'Coordinates plan {{value0}}', { value0: program })
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          data-worktree-card-planner-program=""
          // Why: the card activates on pointerdown; this mark opens the Planner instead.
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            appStoreActions.openPlannerPage()
          }}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Workflow className="size-3" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
