import { useEffect } from 'react'
import { Panel, useReactFlow } from '@xyflow/react'
import { Hand, Maximize, MousePointer2, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react'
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

/** The floating bar at the bottom of a canvas. Must be rendered inside `ReactFlow`. */
export function GraphTools({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Panel
      position="bottom-center"
      // The full width, so the bar can wrap and drop its text on a narrow canvas.
      className="@container/graph-tools pointer-events-none !right-0 !left-0 flex !transform-none justify-center print:hidden"
    >
      <div
        role="group"
        aria-label={label}
        className={cn(
          floatingToolbarSurface,
          'pointer-events-auto max-w-full flex-wrap justify-center'
        )}
      >
        {children}
      </div>
    </Panel>
  )
}

/** Between groups of tools; gone once the bar wraps. */
export function ToolSeparator(): React.JSX.Element {
  return <FloatingToolbarSeparator className="@max-[28rem]/graph-tools:hidden" />
}

export function ToolButton({
  icon: Icon,
  iconClass,
  label,
  text,
  pressed,
  option,
  disabled,
  blocked,
  shortcut,
  onClick
}: {
  icon: LucideIcon
  iconClass?: string
  label: string
  /** Visible next to the icon while the canvas is wide enough. */
  text?: string
  pressed?: boolean
  /** A setting of the drawing: its pressed state is quieter than the tool in use. */
  option?: boolean
  disabled?: boolean
  /** Why it cannot be used now: it stays reachable and its tooltip says so. */
  blocked?: string | null
  shortcut?: string[]
  onClick?: () => void
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-pressed={pressed}
          aria-disabled={blocked ? true : undefined}
          disabled={disabled}
          className={cn(
            floatingToolbarButtonClass(pressed === true && !option),
            option && pressed && 'bg-accent text-popover-foreground',
            text ? 'px-2' : 'w-7 justify-center'
          )}
          onClick={blocked ? undefined : onClick}
        >
          <Icon aria-hidden className={cn('size-3.5 shrink-0', iconClass)} />
          {text ? <span className="@max-[36rem]/graph-tools:hidden">{text}</span> : null}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">
        <span className="flex items-center gap-2">
          {blocked ?? label}
          {shortcut && !blocked ? <ShortcutKeyCombo keys={shortcut} size="compact" /> : null}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

/** Move the view, or select and move what is on it; M and S switch between them. */
export function MoveSelectTools({
  selecting,
  onSelecting,
  selectLabel
}: {
  selecting: boolean
  onSelecting: (selecting: boolean) => void
  selectLabel: string
}): React.JSX.Element {
  const t = useTranslate()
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
    <>
      <ToolButton
        icon={Hand}
        label={t('planner.planBoard.handTool', 'Move view')}
        text={t('planner.planBoard.handToolShort', 'Move')}
        pressed={!selecting}
        shortcut={['M']}
        onClick={() => onSelecting(false)}
      />
      <ToolButton
        icon={MousePointer2}
        label={selectLabel}
        text={t('planner.planBoard.selectToolShort', 'Select')}
        pressed={selecting}
        shortcut={['S']}
        onClick={() => onSelecting(true)}
      />
    </>
  )
}

export function ZoomTools(): React.JSX.Element {
  const t = useTranslate()
  const flow = useReactFlow()
  return (
    <>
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
    </>
  )
}
