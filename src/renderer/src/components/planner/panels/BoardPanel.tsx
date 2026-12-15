import { useTranslate } from '@/i18n/use-translate'
import { PlannerPanelEmpty } from './PlannerPanelEmpty'

export default function BoardPanel(): React.JSX.Element {
  const t = useTranslate()
  return (
    <PlannerPanelEmpty
      title={t('planner.board.emptyTitle', 'No plans yet')}
      body={t('planner.board.emptyBody', 'Plans appear here.')}
    />
  )
}
