import { useTranslate } from '@/i18n/use-translate'
import { PlannerPanelEmpty } from './PlannerPanelEmpty'

export default function WorkflowsPanel(): React.JSX.Element {
  const t = useTranslate()
  return (
    <PlannerPanelEmpty
      title={t('planner.workflows.emptyTitle', 'No workflows yet')}
      body={t('planner.workflows.emptyBody', 'Reusable workflows appear here.')}
    />
  )
}
