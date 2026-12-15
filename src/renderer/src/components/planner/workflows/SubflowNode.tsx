import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { Columns3, Maximize2, Minimize2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Handles } from './StepNode'

/** Expand or collapse a sub-workflow node; it never starts a drag. */
export function ExpandButton({
  expanded,
  onToggle,
  className
}: {
  expanded: boolean
  onToggle: () => void
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const label = expanded
    ? t('planner.workflows.node.collapse', 'Collapse the sub-workflow')
    : t('planner.workflows.node.expand', 'Expand the sub-workflow in place')
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      onClick={(e) => (e.stopPropagation(), onToggle())}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        'nodrag pointer-events-auto grid size-6 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-foreground [&>svg]:size-3.5',
        className
      )}
    >
      {expanded ? <Minimize2 /> : <Maximize2 />}
    </button>
  )
}

export type GroupNodeData = {
  label: string
  uses: string
  /** The instance path, for a group drawn inside another one. */
  path: string
  problem: boolean
  onToggle: () => void
  inner?: boolean
}
export type GroupFlowNode = Node<GroupNodeData, 'group'>

/**
 * An expanded sub-workflow: a frame (a subgraph container) drawn in place of the node, with the
 * inner workflow's nodes inside it between an entry and an exit port. Its header keeps the
 * predefined-process glyph so it still reads as the node it replaces.
 */
export function GroupNode({ data, selected }: NodeProps<GroupFlowNode>): React.JSX.Element {
  return (
    <div
      className={cn(
        'relative size-full rounded-md border border-dashed border-ring bg-muted/30',
        data.inner && 'bg-muted/45',
        data.problem && 'border-destructive',
        selected && 'ring-2 ring-callout-note'
      )}
    >
      <div className="flex h-10 items-center gap-2 border-b border-dashed border-ring/60 px-3">
        <Columns3 aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate text-[13px] font-semibold">{data.label}</span>
        <span className="min-w-0 truncate font-mono text-[10.5px] text-muted-foreground">
          {data.uses}
        </span>
        {data.inner && (
          <span className="min-w-0 truncate font-mono text-[10.5px] text-muted-foreground/70">
            {data.path}
          </span>
        )}
        <ExpandButton expanded onToggle={data.onToggle} className="ml-auto shrink-0" />
      </div>
      <Handles connectable={!data.inner} />
    </div>
  )
}

export type PortNodeData = { side: 'in' | 'out'; vertical?: boolean }
export type PortFlowNode = Node<PortNodeData, 'port'>

/** Where the parent's edges enter and leave an expanded group. */
export function PortNode({ data }: NodeProps<PortFlowNode>): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      className={cn(
        data.vertical ? 'h-14 w-[22px] [writing-mode:vertical-rl] rotate-180' : 'h-[22px] w-14',
        'flex items-center justify-center rounded-full border border-ring/70 bg-muted text-[10px] font-semibold tracking-wide text-muted-foreground uppercase'
      )}
    >
      {data.side === 'in'
        ? t('planner.workflows.node.entry', 'entry')
        : t('planner.workflows.node.exit', 'exit')}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="!opacity-0"
      />
    </div>
  )
}
