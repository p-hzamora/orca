import { FolderPlus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { PlannerPanelEmpty } from '../ui/PlannerPanelEmpty'

/** Shown for a plan without tasks, or before the first plan. */
export function PlanBoardEmpty({
  hasPlan,
  onNewPlan,
  onNewTask
}: {
  hasPlan: boolean
  onNewPlan: () => void
  /** Absent when the shown plan takes no new tasks. */
  onNewTask?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <PlannerPanelEmpty
        title={
          hasPlan
            ? t('planner.board.emptyTitle', 'No tasks yet')
            : t('planner.planBoard.noPlansTitle', 'No plans yet')
        }
        body={
          hasPlan
            ? t('planner.planBoard.emptyPlanBody', 'Add the first task of this plan.')
            : t('planner.planBoard.noPlansBody', 'Create a plan, then add its tasks.')
        }
      />
      {onNewTask ? (
        <Button type="button" size="sm" onClick={onNewTask}>
          <Plus aria-hidden />
          {t('planner.board.newTask', 'New task')}
        </Button>
      ) : (
        <Button type="button" size="sm" onClick={onNewPlan}>
          <FolderPlus aria-hidden />
          {t('planner.newPlan.title', 'New plan')}
        </Button>
      )}
    </div>
  )
}
