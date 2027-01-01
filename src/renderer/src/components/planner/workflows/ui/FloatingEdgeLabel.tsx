import { EdgeLabelRenderer } from '@xyflow/react'
import { Check, RotateCcw, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { FloatingFlowEdge } from '../model/canvas-types'

/** The branch name or loop mark on an edge; a click selects the edge. */
export function FloatingEdgeLabel({
  data,
  selected,
  x,
  y
}: {
  data: NonNullable<FloatingFlowEdge['data']>
  selected: boolean
  x: number
  y: number
}): React.JSX.Element {
  const t = useTranslate()
  const loopText = t('planner.workflows.edge.loop', 'loop')
  return (
    <EdgeLabelRenderer>
      <button
        type="button"
        title={data.when ? `${data.label}: ${data.when}` : (data.label ?? loopText)}
        onClick={data.onSelect}
        className={cn(
          'nodrag nopan pointer-events-auto absolute flex items-center gap-1 rounded-full border bg-card py-0.5 pr-2 pl-1 font-mono text-[11px] shadow-xs',
          data.tone === 'yes' && 'border-status-success/50 text-status-success',
          data.tone === 'no' && 'border-destructive/50 text-destructive',
          data.tone === 'plain' && 'border-callout-important/50 text-callout-important',
          selected && 'ring-2 ring-callout-note'
        )}
        style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}
      >
        <span
          className={cn(
            'grid size-4 place-items-center rounded-full [&>svg]:size-2.5',
            data.tone === 'yes' && 'bg-status-success/20',
            data.tone === 'no' && 'bg-destructive/20',
            data.tone === 'plain' && 'bg-callout-important/20'
          )}
        >
          {data.back ? (
            <RotateCcw />
          ) : data.tone === 'yes' ? (
            <Check />
          ) : data.tone === 'no' ? (
            <X />
          ) : null}
        </span>
        {data.label ?? loopText}
        {data.when && (
          <span
            className="size-1 rounded-full bg-current opacity-60"
            aria-label={t('planner.workflows.edge.hasMeaning', 'has a meaning')}
          />
        )}
      </button>
    </EdgeLabelRenderer>
  )
}
