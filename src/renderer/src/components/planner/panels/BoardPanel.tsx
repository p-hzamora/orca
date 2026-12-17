import { PlanBoardView } from '../board/PlanBoardView'
import { PlannerBoardView } from '../board/PlannerBoardView'
import { useBoard } from '../board/use-board'
import { PlanPanel } from './PlanPanel'

export default function BoardPanel(): React.JSX.Element {
  const board = useBoard()
  return board.opened ? (
    <PlannerBoardView board={board} onBack={() => board.openTask(null)} />
  ) : (
    <PlanBoardView
      board={board}
      renderPlanPanel={(planId) => <PlanPanel key={planId} defaultPlanId={planId} />}
    />
  )
}
