import { useState } from 'react'
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSidebarResize } from '@/hooks/useSidebarResize'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

const MIN = 220
const MAX = 560
const STEP = 16
const WIDTH_VAR = '--planner-panel-width'

const clamp = (width: number): number => Math.min(MAX, Math.max(MIN, width))
const applyWidth = (node: HTMLElement, width: number): void =>
  node.style.setProperty(WIDTH_VAR, `${width}px`)

/** A side column that resizes and collapses on wide pages; narrow pages stack it at full width. */
export function SidePanel({
  side,
  storageKey,
  label,
  defaultWidth,
  className,
  children
}: {
  side: 'left' | 'right'
  storageKey: string
  label: string
  defaultWidth: number
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const widthKey = `planner.panel.${storageKey}.width`
  const collapsedKey = `planner.panel.${storageKey}.collapsed`
  const [width, setWidth] = useState(() =>
    clamp(Number(localStorage.getItem(widthKey)) || defaultWidth)
  )
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(collapsedKey) === '1')
  const save = (next: number): void => {
    setWidth(clamp(next))
    localStorage.setItem(widthKey, String(clamp(next)))
  }
  const toggle = (): void => {
    setCollapsed(!collapsed)
    localStorage.setItem(collapsedKey, collapsed ? '0' : '1')
  }
  const grow = side === 'left' ? 1 : -1
  const { containerRef, onResizeStart } = useSidebarResize<HTMLElement>({
    isOpen: !collapsed,
    width,
    minWidth: MIN,
    maxWidth: MAX,
    deltaSign: grow,
    setWidth: save,
    applyRenderedSize: applyWidth
  })
  const Icon =
    side === 'left'
      ? collapsed
        ? PanelLeftOpen
        : PanelLeftClose
      : collapsed
        ? PanelRightOpen
        : PanelRightClose
  const toggleLabel = collapsed
    ? t('planner.panel.expand', 'Show {{value0}}', { value0: label })
    : t('planner.panel.collapse', 'Hide {{value0}}', { value0: label })

  return (
    <aside
      ref={containerRef}
      aria-label={label}
      className={cn(
        'relative flex min-h-0 shrink-0 flex-col border-border',
        side === 'left'
          ? 'border-b @3xl/rail-page:border-r @3xl/rail-page:border-b-0'
          : 'border-t @3xl/rail-page:border-t-0 @3xl/rail-page:border-l',
        collapsed ? '@3xl/rail-page:w-9' : '@3xl/rail-page:w-(--planner-panel-width)',
        className
      )}
    >
      <div className={cn('flex shrink-0 p-1', side === 'left' && !collapsed && 'justify-end')}>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={toggle}
        >
          <Icon aria-hidden />
        </Button>
      </div>
      {/* Hidden, not unmounted: the panel keeps its search, tab and drafts. */}
      <div className={cn('flex min-h-0 flex-1 flex-col', collapsed && 'hidden')}>{children}</div>
      {collapsed ? null : (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={t('planner.panel.resize', 'Resize {{value0}}', { value0: label })}
          aria-valuenow={width}
          aria-valuemin={MIN}
          aria-valuemax={MAX}
          onMouseDown={onResizeStart}
          onKeyDown={(event) => {
            const step = event.key === 'ArrowRight' ? STEP : event.key === 'ArrowLeft' ? -STEP : 0
            if (step !== 0) {
              event.preventDefault()
              save(width + step * grow)
            }
          }}
          className={cn(
            'absolute inset-y-0 z-10 hidden w-1 cursor-col-resize outline-none hover:bg-ring/40 focus-visible:bg-ring/60 @3xl/rail-page:block',
            side === 'left' ? 'right-0' : 'left-0'
          )}
        />
      )}
    </aside>
  )
}
