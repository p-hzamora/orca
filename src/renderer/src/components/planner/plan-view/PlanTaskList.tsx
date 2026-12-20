import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import { PlannerProjectBadge } from '../ui/PlannerProjectBadge'
import type { PlanViewData } from './use-plan-view'

/** Each task of the plan with its steps and their status, as text rather than colour alone. */
export function PlanTaskList({
  tasks
}: {
  readonly tasks: PlanViewData['tasks']
}): React.JSX.Element {
  const t = useTranslate()
  const status: Record<string, string> = {
    pending: t('planner.planView.statusPending', 'Pending'),
    claimed: t('planner.planView.statusClaimed', 'Running'),
    completed: t('planner.planView.statusCompleted', 'Completed'),
    failed: t('planner.planView.statusFailed', 'Failed'),
    skipped: t('planner.planView.statusSkipped', 'Skipped'),
    split: t('planner.planView.statusSplit', 'Split')
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {tasks.map((task) => (
        <li key={task.id} className="flex flex-col gap-1">
          <span className="flex items-center gap-2">
            <span className="font-mono text-xs font-medium">{task.id}</span>
            <PlannerProjectBadge project={task.project} />
          </span>
          <ul className="m-0 flex list-none flex-col gap-0.5 pl-3">
            {task.steps.map((step) => (
              <li key={step.id} className="flex items-center gap-2 text-xs">
                <span className="min-w-0 truncate font-mono">{step.id}</span>
                <Badge variant="outline">{status[step.status] ?? step.status}</Badge>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
