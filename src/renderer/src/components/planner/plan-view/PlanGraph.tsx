import { useMemo } from 'react'
import { Position, ReactFlow, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { LinkView } from './link-view'

/** Decorative drawing of the links: no drag, no focus, hidden from assistive tech; the table carries the data. */
export default function PlanGraph({
  view,
  classOf,
  heightClass = 'h-56'
}: {
  readonly view: LinkView
  /** Extra class for a task's node, such as its status colour. */
  readonly classOf?: (taskId: string) => string | undefined
  readonly heightClass?: string
}): React.JSX.Element {
  const nodes = useMemo<Node[]>(
    () =>
      view.nodes.map((node) => ({
        id: node.id,
        position: { x: node.x, y: node.y },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: { label: node.id },
        className: classOf?.(node.id)
      })),
    [view, classOf]
  )
  const edges = useMemo<Edge[]>(
    () =>
      view.edges.map((edge) => ({
        id: edge.id,
        source: edge.from,
        target: edge.to,
        label: edge.mode
      })),
    [view]
  )
  return (
    <div aria-hidden="true" className={`${heightClass} w-full rounded-md border border-border`}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        disableKeyboardA11y
        panOnDrag={false}
        zoomOnScroll={false}
        edgesFocusable={false}
        proOptions={{ hideAttribution: true }}
      />
    </div>
  )
}
