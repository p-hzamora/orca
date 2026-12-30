import { Redo2, Undo2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { GraphTools, MoveSelectTools, ToolButton, ToolSeparator, ZoomTools } from './graph-tools'

/** The plan graph's floating tools. Must be rendered inside `ReactFlow`. */
export function GraphToolbar({
  selecting,
  onSelecting,
  undo,
  redo
}: {
  selecting: boolean
  onSelecting: (selecting: boolean) => void
  undo?: () => void
  redo?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <GraphTools label={t('planner.planBoard.graphTools', 'Graph tools')}>
      <MoveSelectTools
        selecting={selecting}
        onSelecting={onSelecting}
        selectLabel={t('planner.planBoard.selectTool', 'Select and move tasks')}
      />
      <ToolSeparator />
      <ToolButton
        icon={Undo2}
        label={t('planner.planBoard.undoMove', 'Undo move')}
        disabled={!undo}
        onClick={undo}
      />
      <ToolButton
        icon={Redo2}
        label={t('planner.planBoard.redoMove', 'Redo move')}
        disabled={!redo}
        onClick={redo}
      />
      <ToolSeparator />
      <ZoomTools />
    </GraphTools>
  )
}
