import { useEffect } from 'react'
import { Panel, useReactFlow } from '@xyflow/react'
import {
  Hand,
  Maximize,
  MousePointer2,
  Redo2,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon
} from 'lucide-react'
import {
  floatingToolbarButtonClass,
  floatingToolbarSurface,
  FloatingToolbarSeparator
} from '@/components/ui/floating-toolbar'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import { cn } from '@/lib/class-names'

function ToolButton({
  icon: Icon,
  label,
  text,
  pressed,
  disabled,
  shortcut,
  onClick
}: {
  icon: LucideIcon
  label: string
  /** Visible next to the icon. */
  text?: string
  pressed?: boolean
  disabled?: boolean
  shortcut?: string
  onClick?: () => void
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          disabled={disabled}
          className={cn(
            floatingToolbarButtonClass(pressed === true),
            text ? 'px-2' : 'w-7 justify-center'
          )}
          onClick={onClick}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {text ? <span>{text}</span> : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">
        <span className="flex items-center gap-2">
          {label}
          {shortcut ? <ShortcutKeyCombo keys={[shortcut]} size="compact" /> : null}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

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
  const flow = useReactFlow()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const key = event.key.toLowerCase()
      if ((key !== 'm' && key !== 's') || event.defaultPrevented || event.repeat) {
        return
      }
      // A bare letter belongs to whatever is being typed into.
      const typing =
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, [contenteditable="true"], .xterm')
      if (typing || event.metaKey || event.ctrlKey || event.altKey || hasVisibleOverlay()) {
        return
      }
      event.preventDefault()
      onSelecting(key === 's')
    }
    addAppKeyListener('keydown', onKeyDown)
    return () => removeAppKeyListener('keydown', onKeyDown)
  }, [onSelecting])
  return (
    <Panel position="bottom-center">
      <div
        role="group"
        aria-label={t('planner.planBoard.graphTools', 'Graph tools')}
        className={floatingToolbarSurface}
      >
        <ToolButton
          icon={Hand}
          label={t('planner.planBoard.handTool', 'Move view')}
          text={t('planner.planBoard.handToolShort', 'Move')}
          pressed={!selecting}
          shortcut="M"
          onClick={() => onSelecting(false)}
        />
        <ToolButton
          icon={MousePointer2}
          label={t('planner.planBoard.selectTool', 'Select and move tasks')}
          text={t('planner.planBoard.selectToolShort', 'Select')}
          pressed={selecting}
          shortcut="S"
          onClick={() => onSelecting(true)}
        />
        <FloatingToolbarSeparator />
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
        <FloatingToolbarSeparator />
        <ToolButton
          icon={ZoomOut}
          label={t('planner.workflows.canvas.zoomOut', 'Zoom out')}
          onClick={() => void flow.zoomOut()}
        />
        <ToolButton
          icon={ZoomIn}
          label={t('planner.workflows.canvas.zoomIn', 'Zoom in')}
          onClick={() => void flow.zoomIn()}
        />
        <ToolButton
          icon={Maximize}
          label={t('planner.workflows.canvas.fit', 'Fit view')}
          onClick={() => void flow.fitView({ padding: 0.15, maxZoom: 1 })}
        />
      </div>
    </Panel>
  )
}
