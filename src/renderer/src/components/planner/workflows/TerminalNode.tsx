import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

/** `vertical`: the text runs upwards and the pill stands up, narrow along a horizontal flow. */
export type TerminalNodeData = { label: 'Start' | 'End'; vertical?: boolean }
export type TerminalFlowNode = Node<TerminalNodeData, 'terminal'>

/**
 * The flowchart terminator (ISO 5807): where the flow starts and ends. Drawn by the editor
 * only; orca-planner workflows have no start or end node, and these never reach the YAML.
 */
export function TerminalNode({ data, selected }: NodeProps<TerminalFlowNode>): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      className={cn(
        data.vertical ? 'h-[72px] w-8 [writing-mode:vertical-rl] rotate-180' : 'h-8 w-24',
        'flex items-center justify-center rounded-full border border-muted-foreground/60 bg-muted text-[11px] font-semibold tracking-wide text-muted-foreground uppercase',
        selected && 'border-callout-note ring-2 ring-callout-note'
      )}
    >
      {data.label === 'Start'
        ? t('planner.workflows.node.start', 'Start')
        : t('planner.workflows.node.end', 'End')}
      {/* Edges attach through FloatingEdge; React Flow still needs a handle to draw them. */}
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        className="!opacity-0"
      />
    </div>
  )
}
