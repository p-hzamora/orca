import { ArrowUpRight, Workflow } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { PlannerProjectBadge } from '../ui/PlannerProjectBadge'
import { TicketKey } from '../ui/TicketKey'
import type { Task } from '#shared/planner/planner-types'
import { requestSummary } from '#shared/planner/request-ticket'

export function TaskHeader({
  task,
  progress,
  next,
  actions,
  reasons,
  onOpenWorkflow
}: {
  task: Task
  progress: { done: number; total: number }
  next: string
  actions: React.ReactNode
  reasons: React.ReactNode
  onOpenWorkflow: () => void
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
        <h2
          className="min-w-0 truncate font-mono text-sm font-semibold"
          title={requestSummary(task.request, task.ticket)}
        >
          {task.id}
        </h2>
        {task.ticket ? <TicketKey ticket={task.ticket} className="max-w-48" /> : null}
        {task.workflow ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline" size="xs" onClick={onOpenWorkflow}>
                <Workflow aria-hidden />
                <span className="font-mono">{task.workflow}</span>
                <ArrowUpRight aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {t('planner.board.openWorkflow', 'Open this workflow')}
            </TooltipContent>
          </Tooltip>
        ) : (
          <Badge variant="outline">
            <span className="font-mono">{t('planner.board.manual', 'manual')}</span>
          </Badge>
        )}
        <PlannerProjectBadge project={task.project} />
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
        <div className="ml-auto flex flex-wrap items-center gap-1.5">{actions}</div>
      </div>
      {reasons}
      {task.project ? (
        <p className="text-xs break-all text-muted-foreground select-text">
          {t('planner.project.fullPath', 'Project folder: {{path}}', { path: task.project })}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{t('planner.board.next', 'Next')}: </span>
        {next}
      </p>
    </div>
  )
}
