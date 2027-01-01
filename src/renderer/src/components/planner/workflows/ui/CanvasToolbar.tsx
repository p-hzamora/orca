import { ArrowDown, ArrowRight, Boxes, Redo2, Type, Undo2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import {
  GraphTools,
  MoveSelectTools,
  ToolButton,
  ToolSeparator,
  ZoomTools
} from '../../ui/graph-tools'
import type { CanvasView } from '../model/use-canvas-view'
import type { useDraftEdits } from '../model/use-draft-edits'
import type { EditorDoc } from '../model/use-editor-doc'
import type { EditorExtras } from '../wiring/use-editor-extras'

const modKey = (): string => (navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl')

/** The workflow canvas's floating tools. Must be rendered inside `ReactFlow`. */
export function CanvasToolbar({
  view,
  history,
  edits,
  group
}: {
  view: CanvasView
  history: EditorDoc['history']
  edits: Pick<ReturnType<typeof useDraftEdits>, 'turn' | 'changeText'>
  group: EditorExtras['group']
}): React.JSX.Element {
  const t = useTranslate()
  const { direction, terminalText, selecting } = view
  return (
    <GraphTools label={t('planner.workflows.canvas.tools', 'Canvas tools')}>
      <MoveSelectTools
        selecting={selecting}
        onSelecting={view.setSelecting}
        selectLabel={t('planner.workflows.canvas.selectTool', 'Select and move steps')}
      />
      <ToolButton
        icon={Boxes}
        label={t('planner.workflows.group.button', 'Group selection')}
        blocked={
          group.picks.size === 0
            ? t(
                'planner.workflows.group.pickFirst',
                'Pick steps first: drag a box with the Select tool, or Shift-click them.'
              )
            : group.reason
        }
        onClick={group.openDialog}
      />
      <ToolSeparator />
      <ToolButton
        icon={Undo2}
        label={t('planner.workflows.undo', 'Undo')}
        shortcut={[modKey(), 'Z']}
        disabled={!history.canUndo}
        onClick={history.undo}
      />
      <ToolButton
        icon={Redo2}
        label={t('planner.workflows.redo', 'Redo')}
        shortcut={[modKey(), 'Y']}
        disabled={!history.canRedo}
        onClick={history.redo}
      />
      <ToolSeparator />
      <ToolButton
        icon={ArrowDown}
        label={t('planner.workflows.vertical', 'Vertical layout')}
        option
        pressed={direction === 'TB'}
        onClick={() => edits.turn('TB')}
      />
      <ToolButton
        icon={ArrowRight}
        label={t('planner.workflows.horizontal', 'Horizontal layout')}
        option
        pressed={direction === 'LR'}
        onClick={() => edits.turn('LR')}
      />
      <ToolSeparator />
      <ToolButton
        icon={Type}
        label={t('planner.workflows.textAcross', 'Horizontal Start/End text')}
        option
        pressed={terminalText === 'horizontal'}
        onClick={() => edits.changeText('horizontal')}
      />
      <ToolButton
        icon={Type}
        iconClass="-rotate-90"
        label={t('planner.workflows.textUp', 'Vertical Start/End text')}
        option
        pressed={terminalText === 'vertical'}
        onClick={() => edits.changeText('vertical')}
      />
      <ToolSeparator />
      <ZoomTools />
    </GraphTools>
  )
}
