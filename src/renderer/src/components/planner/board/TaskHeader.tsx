import { Badge } from '@/components/ui/badge'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '../../../../../shared/planner/planner-types'

export function TaskHeader({
  task,
  progress,
  next,
  actions,
  reasons,
  execute
}: {
  task: Task
  progress: { done: number; total: number }
  next: string
  actions: React.ReactNode
  reasons: React.ReactNode
  execute: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const { done, total } = progress
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-(--rail-page-gutter) py-2.5">
      <div
        role="group"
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
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {actions}
          {execute}
        </div>
      </div>
      {reasons}
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{t('planner.board.next', 'Next')}: </span>
        {next}
      </p>
    </div>
  )
}
