import type { Node, NodeProps } from '@xyflow/react'
import { cn } from '@/lib/class-names'

export type PageNodeData = { part: 'sheet' | 'frame' }
export type PageFlowNode = Node<PageNodeData, 'page'>

/**
 * The page the layout is made for, drawn behind the flow: the sheet's edge, and a dashed line
 * round the printable area inside its margins. A guide only: never exported.
 */
export function PageNode({ data }: NodeProps<PageFlowNode>) {
  return (
    <div
      data-testid={`page-${data.part}`}
      aria-hidden
      className={cn(
        'pointer-events-none size-full',
        data.part === 'sheet'
          ? 'rounded-sm border border-foreground/25 shadow-[0_0_0_1px_rgb(0_0_0/0.4),0_12px_40px_-8px_rgb(0_0_0/0.7)]'
          : 'border border-dashed border-callout-note/60'
      )}
    />
  )
}
