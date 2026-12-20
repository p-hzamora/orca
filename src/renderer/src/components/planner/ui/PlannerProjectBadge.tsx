import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { projectLabel } from '../lib/project-label'

/** The folder a task runs in, as its last segment; the full path is in the tooltip and in the task header. */
export function PlannerProjectBadge({
  project,
  className
}: {
  /** Absolute path, or undefined for "No project". */
  project: string | undefined
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const label = project ? projectLabel(project) : t('planner.project.none', 'No project')
  const badge = (
    <Badge variant="outline" className={cn('min-w-0 max-w-40 font-normal', className)}>
      <span className="min-w-0 truncate">{label}</span>
    </Badge>
  )
  if (!project) {
    return badge
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>{badge}</TooltipTrigger>
      <TooltipContent>
        {t('planner.project.fullPath', 'Project folder: {{path}}', { path: project })}
      </TooltipContent>
    </Tooltip>
  )
}
