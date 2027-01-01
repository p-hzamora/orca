import { useCallback, useEffect, useMemo, useState } from 'react'
import { Position, ReactFlow, useNodesState, type Edge, type Node } from '@xyflow/react'
import './flow-canvas.css'
import { useTranslate } from '@/i18n/use-translate'
import type { LinkView } from '../domain/link-view'
import { canvasAriaLabels } from './canvas-aria'
import { CanvasGrid } from './FlowGrid'
import { GraphToolbar } from './GraphToolbar'
import { useGraphMoves } from './use-graph-moves'

/**
 * The links of a plan. Without `onOpen` it is a still picture, hidden from assistive tech. With it,
 * a read-only canvas: pan, zoom and, with the select tool, rearrange (not saved). Double-click or Enter
 * opens a task.
 */
export default function PlanGraph({
  view,
  waitIds,
  cardOf,
  withMenu,
  onOpen,
  heightClass = 'h-56'
}: {
  readonly view: LinkView
  /** Edges that are waits rather than links, drawn dashed. */
  readonly waitIds?: ReadonlySet<string>
  /** What a task's node shows on the interactive canvas. */
  readonly cardOf?: (taskId: string) => React.ReactNode
  /** Puts a task's node inside its right-click menu. */
  readonly withMenu?: (taskId: string, node: React.ReactElement) => React.ReactNode
  readonly onOpen?: (taskId: string) => void
  readonly heightClass?: string
}): React.JSX.Element {
  const t = useTranslate()
  const waitsLabel = t('planner.planBoard.waitEdge', 'waits')
  const interactive = onOpen !== undefined
  // The hand is the default: a left drag meant to move the view never moves a task by accident.
  const [selecting, setSelecting] = useState(false)
  const labelOf = useCallback(
    (id: string): React.ReactNode => {
      if (!onOpen) {
        return id
      }
      const node = (
        <button
          type="button"
          className="block w-full rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          // A keyboard press has no click count; the mouse opens by double-click on the node.
          onClick={(event) => event.detail === 0 && onOpen(id)}
        >
          {cardOf?.(id) ?? id}
        </button>
      )
      return withMenu ? withMenu(id, node) : node
    },
    [onOpen, cardOf, withMenu]
  )
  const drawn = useMemo<Node[]>(
    () =>
      view.nodes.map((node) => ({
        id: node.id,
        // Task cards are larger than the plain nodes the layout is spaced for.
        position: interactive ? { x: node.x * 1.3, y: node.y * 1.2 } : { x: node.x, y: node.y },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        data: { label: labelOf(node.id) },
        className: interactive ? '!w-56 !p-0 !text-left' : undefined,
        // React Flow turns the pointer off on nodes that cannot be dragged or selected, as with the hand.
        style: interactive ? { pointerEvents: 'all' } : undefined
      })),
    [view, interactive, labelOf]
  )
  const [nodes, setNodes, onNodesChange] = useNodesState(drawn)
  const moves = useGraphMoves(nodes, setNodes)
  // A refresh keeps where the reader put each task.
  useEffect(() => {
    setNodes((shown) => {
      const before = new Map(shown.map((n) => [n.id, n]))
      return drawn.map((n) => {
        const old = before.get(n.id)
        return old ? { ...old, ...n, position: old.position } : n
      })
    })
  }, [drawn, setNodes])
  const edges = useMemo<Edge[]>(
    () =>
      view.edges.map((edge) => ({
        id: edge.id,
        source: edge.from,
        target: edge.to,
        ...(waitIds?.has(edge.id)
          ? { label: waitsLabel, style: { strokeDasharray: '6 4' } }
          : { label: edge.mode })
      })),
    [view, waitIds, waitsLabel]
  )
  return (
    <div
      tabIndex={interactive ? -1 : undefined}
      // Takes focus from the search box, so M and S reach the tools. A press in a node's menu, which
      // React also reports here, must leave the focus there.
      onPointerDownCapture={
        interactive
          ? (event) => {
              if (event.target instanceof Element && event.currentTarget.contains(event.target)) {
                event.currentTarget.focus({ preventScroll: true })
              }
            }
          : undefined
      }
      {...(interactive
        ? { role: 'region', 'aria-label': t('planner.planBoard.graphRegion', 'Task graph') }
        : { 'aria-hidden': true })}
      data-plan-graph=""
      className={`outline-none ${heightClass} w-full overflow-hidden rounded-md border border-border`}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onNodeDoubleClick={(_, node) => onOpen?.(node.id)}
        ariaLabelConfig={canvasAriaLabels(t)}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        minZoom={0.1}
        nodesDraggable={selecting}
        onNodeDragStart={moves.remember}
        onSelectionDragStart={moves.remember}
        selectionOnDrag={selecting}
        nodesConnectable={false}
        elementsSelectable={selecting}
        nodesFocusable={false}
        edgesFocusable={false}
        disableKeyboardA11y
        deleteKeyCode={null}
        // With the select tool a left drag draws a box; the middle and right buttons still pan.
        panOnDrag={interactive && (selecting ? [1, 2] : true)}
        zoomOnScroll={interactive}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
      >
        {interactive ? (
          <>
            <CanvasGrid />
            <GraphToolbar
              selecting={selecting}
              onSelecting={setSelecting}
              undo={moves.undo}
              redo={moves.redo}
            />
          </>
        ) : null}
      </ReactFlow>
    </div>
  )
}
