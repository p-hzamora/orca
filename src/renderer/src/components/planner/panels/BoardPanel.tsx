import { PlannerBoardView } from '../board/PlannerBoardView'
import { PlanPanel } from './PlanPanel'

export default function BoardPanel(): React.JSX.Element {
  return (
    <PlannerBoardView
      renderPlanPanel={(taskId) => <PlanPanel key={taskId} defaultPlanId={taskId} />}
    />
  )
}
