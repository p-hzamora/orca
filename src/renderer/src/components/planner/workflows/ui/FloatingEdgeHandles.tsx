import { EdgeLabelRenderer } from '@xyflow/react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { Point } from '../model/model'

type Press = (e: PointerEvent) => void

/** The grips of a selected edge: its two ends, its segments and its bends. */
export function FloatingEdgeHandles({
  source,
  target,
  start,
  end: stop,
  segments,
  bends,
  zoom,
  onEnd,
  onSegment,
  onBend,
  onRemoveBend
}: {
  source: string
  target: string
  start: Point
  end: Point
  segments: { k: number; vertical: boolean; mid: Point }[]
  bends: Point[]
  zoom: number
  onEnd: (end: 'source' | 'target') => Press
  onSegment: (k: number, vertical: boolean) => Press
  onBend: (i: number) => Press
  onRemoveBend: (i: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  const onBendKey = (i: number) => (e: KeyboardEvent) => {
    if (e.key !== 'Delete' && e.key !== 'Backspace') {
      return
    }
    // Only the bend goes: React Flow must not delete the selected edge as well.
    e.stopPropagation()
    e.preventDefault()
    onRemoveBend(i)
  }

  const grip = (x: number, y: number) => ({
    transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${1 / zoom})`
  })
  const handle =
    'nodrag nopan pointer-events-auto absolute border-2 border-callout-note bg-card shadow-xs focus-visible:outline-2 focus-visible:outline-callout-note'
  return (
    <EdgeLabelRenderer>
      {(['source', 'target'] as const).map((end) => {
        const { x, y } = end === 'source' ? start : stop
        return (
          <button
            key={end}
            type="button"
            aria-label={t(
              'planner.workflows.edge.pickSide',
              'Drag to pick the side of {{value0}} this edge attaches to',
              { value0: end === 'source' ? source : target }
            )}
            title={t('planner.workflows.edge.pickSideTitle', 'Drag round the node to pick a side')}
            className={cn(
              handle,
              'size-3 cursor-grab touch-none rounded-full active:cursor-grabbing'
            )}
            style={grip(x, y)}
            onPointerDown={onEnd(end)}
          />
        )
      })}
      {segments.map(({ k, vertical, mid }) => {
        const way = vertical
          ? t('planner.workflows.edge.leftRight', 'left or right')
          : t('planner.workflows.edge.upDown', 'up or down')
        return (
          <button
            key={`s${k}`}
            type="button"
            aria-label={t(
              'planner.workflows.edge.segment',
              'Segment {{value0}}: drag to move it {{value1}}',
              { value0: k + 1, value1: way }
            )}
            title={t(
              'planner.workflows.edge.segmentTitle',
              'Drag to move this part of the line {{value0}}',
              { value0: way }
            )}
            className={cn(
              handle,
              // Filled, so a grip reads as part of the line rather than a gap in it.
              'touch-none rounded-full bg-callout-note',
              vertical ? 'h-4 w-1.5 cursor-ew-resize' : 'h-1.5 w-4 cursor-ns-resize'
            )}
            style={grip(mid.x, mid.y)}
            onPointerDown={onSegment(k, vertical)}
          />
        )
      })}
      {bends.map((p, i) => (
        <button
          // oxlint-disable-next-line react-doctor/no-array-index-as-key -- SAFETY: a bend is its position in the line; its drag handlers read the index
          key={i}
          type="button"
          aria-label={t(
            'planner.workflows.edge.bend',
            'Bend {{value0}}: drag to move, double-click or Delete to remove',
            { value0: i + 1 }
          )}
          title={t(
            'planner.workflows.edge.bendTitle',
            'Drag to move · double-click or Delete to remove'
          )}
          className={cn(handle, 'size-2.5 cursor-move touch-none rounded-[2px]')}
          style={grip(p.x, p.y)}
          onPointerDown={onBend(i)}
          onDoubleClick={(e) => (e.stopPropagation(), onRemoveBend(i))}
          onKeyDown={onBendKey(i)}
        />
      ))}
    </EdgeLabelRenderer>
  )
}
