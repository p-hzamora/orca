import { PlanBoardView } from '../board/PlanBoardView'
import { PlannerBoardView } from '../board/PlannerBoardView'
import { useBoard } from '../board/use-board'

export default function BoardPanel(): React.JSX.Element {
  const board = useBoard()
  return board.opened ? (
    <PlannerBoardView board={board} onBack={() => board.openTask(null)} />
  ) : (
    <PlanBoardView board={board} />
  )
}
