import { useMemo } from 'react'
import { Position, ReactFlow, type Edge, type Node } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { LinkView } from './link-view'

/** Decorative drawing of the links: no drag, no focus, hidden from assistive tech; the table carries the data. */
export default function PlanGraph({ view }: { readonly view: LinkView }): React.JSX.Element {
  const nodes = useMemo<Node[]>(
    () =>
      view.nodes.map((node) => ({
        id: node.id,
        position: { x: node.x, y: node.y },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: { label: node.id }
      })),
    [view]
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
    <div aria-hidden="true" className="h-56 w-full rounded-md border border-border">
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
