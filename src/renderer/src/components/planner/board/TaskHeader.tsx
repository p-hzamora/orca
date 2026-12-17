import { Pencil, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '../../../../../shared/planner/planner-types'
import type { EditEligibility } from './edit'

export function TaskHeader({
  task,
  eligibility,
  progress,
  next,
  onEdit,
  onDelete,
  execute
}: {
  task: Task
  eligibility: EditEligibility | null
  progress: { done: number; total: number }
  next: string
  onEdit: () => void
  onDelete: () => void
  execute: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const { done, total } = progress
  const canEdit = eligibility?.allowed === true
  const editButton = (
    <Button
      type="button"
      variant="outline"
      size="toolbar"
      aria-disabled={canEdit ? undefined : true}
      onClick={() => {
        if (canEdit) {
          onEdit()
        }
      }}
    >
      <Pencil className="size-3.5" aria-hidden />
      {t('planner.board.edit', 'Edit task')}
    </Button>
  )
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-(--rail-page-gutter) py-2.5">
      <div
        role="toolbar"
        aria-label={t('planner.board.taskActions', 'Task actions')}
        className="flex flex-wrap items-center gap-x-3 gap-y-2"
      >
        <h2 className="min-w-0 truncate font-mono text-sm font-semibold" title={task.request}>
          {task.id}
        </h2>
        <Badge variant="outline">
          <span className="font-mono">{task.workflow ?? t('planner.board.manual', 'manual')}</span>
        </Badge>
        <Badge variant="outline">
          {task.hitl
            ? t('planner.board.hitl', 'human in the loop')
            : t('planner.board.noHitl', 'no human in the loop')}
        </Badge>
        <div className="flex items-center gap-2">
          <progress
            className="h-1.5 w-28 overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-status-success [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-status-success"
            value={done}
            max={Math.max(total, 1)}
            aria-label={t('planner.board.progress', 'Steps finished')}
          />
          <span className="text-xs tabular-nums text-muted-foreground">
            {done}/{total}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          {eligibility && !eligibility.allowed ? (
            <Tooltip>
              <TooltipTrigger asChild>{editButton}</TooltipTrigger>
              <TooltipContent side="bottom">
                {t(eligibility.reasonKey, eligibility.reasonDefault)}
              </TooltipContent>
            </Tooltip>
          ) : (
            editButton
          )}
          {execute}
          <Button
            type="button"
            variant="outline"
            size="icon-toolbar"
            aria-label={t('planner.board.delete', 'Delete task')}
            onClick={onDelete}
          >
            <Trash2 className="size-3.5" aria-hidden />
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{t('planner.board.next', 'Next')}: </span>
        {next}
      </p>
    </div>
  )
}
