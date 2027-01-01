import { useTranslate } from '@/i18n/use-translate'
import { projectLabel } from '../lib/project-label'

/** Where a new task runs. The plan decides it, so there is nothing to pick. */
export function PlanProjectNote({ project }: { project: string | null }): React.JSX.Element {
  const t = useTranslate()
  return (
    <p className="text-xs text-muted-foreground" title={project ?? undefined}>
      {project === null
        ? t(
            'planner.new.noProject',
            'The plan has no workspace yet. Its tasks get their project when you choose one.'
          )
        : t('planner.new.runsIn', 'Runs in {{value0}}', { value0: projectLabel(project) })}
    </p>
  )
}
