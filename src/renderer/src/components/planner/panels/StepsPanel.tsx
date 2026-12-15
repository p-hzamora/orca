import { useTranslate } from '@/i18n/use-translate'
import { PlannerPanelEmpty } from './PlannerPanelEmpty'

export default function StepsPanel(): React.JSX.Element {
  const t = useTranslate()
  return (
    <PlannerPanelEmpty
      title={t('planner.steps.emptyTitle', 'No steps yet')}
      body={t('planner.steps.emptyBody', 'Reusable steps appear here.')}
    />
  )
}
