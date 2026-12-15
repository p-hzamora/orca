import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  ReactFlow,
  useReactFlow,
  useReactFlowStoreApi,
  type EdgeChangeset,
  type NodeChangeset
} from '@xyflow/react'
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import type { StepEntry } from '../../../../../shared/planner/planner-types'
import { useTranslate } from '@/i18n/use-translate'
import { FloatingEdge, type FloatingFlowEdge } from './FloatingEdge'
import { defaultSize, type Box, type Size, type TerminalText, terminalSize } from './layout'
import { Legend } from './Legend'
import { addEdge, terminals, type Direction, type Draft, type Point } from './model'
import type { Route, Routes } from './route'
import { AlignGuides, AlignProvider, snap, useAlign } from './align'
import type { GroupLayout } from './subflow-group'
import type { PageSpec } from './page/page'
import { usePickBox, useFraming } from './use-canvas-gestures'
import { buildNodes } from './canvas-nodes'
import { buildEdges } from './canvas-edges'
import { isTerminal, pageOutline, terminalPlaces, type FlowNode } from './canvas-places'
import { PageNode } from './page/PageNode'
import { StepNode } from './StepNode'
import { GroupNode, PortNode } from './SubflowNode'
import { TerminalNode } from './TerminalNode'

const nodeTypes = {
  step: StepNode,
  terminal: TerminalNode,
  group: GroupNode,
  port: PortNode,
  page: PageNode
}
const edgeTypes = { floating: FloatingEdge }

type Props = {
  draft: Draft
  steps: StepEntry[]
  direction: Direction
  positions: Record<string, Point>
  selected: string | null
  flagged: Set<string>
  onDraft: (d: Draft) => void
  onPositions: (p: Record<string, Point>) => void
  /** A node ID, or an edge as `source->target`. */
  onSelect: (id: string | null) => void
  /** Called once before a drag moves nodes, so the move can be undone in one step. */
  onBeforeMove: () => void
  /** Nodes and edges (`source->target`) deleted together, as one edit. */
  onRemove: (nodes: string[], edges: string[]) => void
  onDropStep: (stepRef: string, at: Point) => void
  /** Node sizes as rendered, for a layout that leaves no overlaps. */
  onSizes: (sizes: Record<string, Size>) => void
  /** Routes the user shaped, by edge ID; editor state like positions. */
  routes: Routes
  /** A new route for an edge, or null to route it automatically again. */
  onRoute: (edgeId: string, route: Route | null) => void
  /** Called once before a route edit or drag, so it can be undone in one step. */
  onBeforeRoute: () => void
  /** Expanded sub-workflow nodes, by node ID, laid out from the CLI's `--expand` drawing. */
  groups: Record<string, GroupLayout>
  /** Expand or collapse the sub-workflow at an instance path (`build`, `build.review`). */
  onToggle: (path: string) => void
  /** The page the flow is laid out for: its outline is drawn behind the flow. Null: Free. */
  page?: PageSpec | null
  /** How big the drawing as it stands prints on the page (null on a Free page). */
  onFit?: (scale: number | null) => void
  /** Which way Start, End, ENTRY and EXIT write their text. */
  terminalText?: TerminalText
}

export function FlowCanvas(props: Props): React.JSX.Element {
  return (
    <AlignProvider>
      <Canvas {...props} />
    </AlignProvider>
  )
}

function Canvas(props: Props): React.JSX.Element {
  const t = useTranslate()
  const { draft, steps, direction, positions, selected, flagged } = props
  const flow = useReactFlow()
  const { optionsStore } = useReactFlowStoreApi()
  // A group of nodes picked together (right-drag a box, or Shift-click). The inspector shows one
  // node; a group moves and deletes as one.
  const [picks, setGroup] = useState<Set<string>>(new Set())
  // Whether a Shift, Ctrl or Cmd key was down at the last pointer press: such a click toggles, and never picks Start or End.
  const toggling = useRef(false)
  // The Start or End last clicked, drawn highlighted.
  const [pickedEnd, setPicked] = useState<string | null>(null)
  const picked = selected ? null : pickedEnd
  // Another node picked from outside (the inspector, a problem link) replaces the group.
  const group = useMemo(
    () =>
      selected && !picks.has(selected) && draft.nodes.some((n) => n.id === selected)
        ? new Set([selected])
        : picks,
    [selected, picks, draft.nodes]
  )
  // React Flow measures each node once rendered; a controlled flow must hand the size back.
  const [measured, setMeasured] = useState<Record<string, { width?: number; height?: number }>>({})

  const { groups, onToggle, page } = props
  const text = props.terminalText ?? 'horizontal'
  const vertical = text === 'vertical'
  const TERMINAL = terminalSize(text)
  const sizeOf = (id: string): Size => {
    if (groups[id]) {
      return groups[id].size
    }
    const m = measured[id]
    if (m?.width && m.height) {
      return { width: m.width, height: m.height }
    }
    return isTerminal(id)
      ? TERMINAL
      : defaultSize(draft.nodes.find((n) => n.id === id)?.kind ?? 'task')
  }

  // Start and End terminators, placed beyond the first and last nodes of the flow; they follow
  // the arrangement until the user drags one, and are never part of the workflow.
  const ends = useMemo(() => terminals(draft), [draft])
  const terminalAt = useMemo(
    () => terminalPlaces({ draft, positions, sizeOf, direction, TERMINAL, ends }),
    [draft.nodes, positions, measured, direction, ends, groups, text] // eslint-disable-line react-hooks/exhaustive-deps
  )
  const outline = useMemo(
    () => pageOutline({ page: page ?? null, draft, positions, sizeOf, terminalAt, TERMINAL }),
    [page, draft.nodes, positions, terminalAt, measured, groups] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const { onFit } = props
  useEffect(() => onFit?.(outline ? outline.scale : null), [outline?.scale]) // eslint-disable-line react-hooks/exhaustive-deps
  const nodes = useMemo(
    () =>
      buildNodes({
        draft,
        steps,
        positions,
        selected,
        flagged,
        measured,
        terminalAt,
        groups,
        onToggle,
        outline,
        vertical,
        picked,
        group
      }),
    [
      draft,
      steps,
      positions,
      selected,
      flagged,
      measured,
      terminalAt,
      group,
      groups,
      onToggle,
      outline,
      vertical,
      picked
    ]
  )
  const { onSelect, onRoute, onBeforeRoute, routes } = props
  const edges = useMemo(
    () =>
      buildEdges({
        draft,
        selected,
        direction,
        onSelect,
        ends,
        routes,
        onRoute,
        onBeforeRoute,
        groups,
        positions,
        group
      }),
    [
      draft,
      selected,
      direction,
      onSelect,
      ends,
      group,
      routes,
      onRoute,
      onBeforeRoute,
      groups,
      positions
    ]
  )

  const ready = draft.nodes.length > 0 && draft.nodes.every((n) => measured[n.id]?.width)
  useFraming({ flow, draft, direction, positions, ready })

  // Alignment while dragging: a node snaps to the centre lines of the others (Alt: no snap).
  const { setGuides, alt } = useAlign()
  const last = useRef<{ id: string; pos: Point } | null>(null)

  const onNodesChange = (changes: NodeChangeset<FlowNode>) => {
    const next = changes.applyTo(nodes)
    const moved = { ...positions }
    // Only the workflow's own nodes have a place of their own; a group's contents follow it.
    for (const n of next) {
      if (!isTerminal(n.id) && !n.parentId && n.type !== 'port' && n.type !== 'page') {
        moved[n.id] = n.position
      }
    }
    // A node or frame inside an expanded sub-workflow keeps where it was moved, by instance path,
    // relative to its frame.
    const inner = new Map(next.filter((n) => n.parentId && n.type !== 'port').map((n) => [n.id, n]))
    for (const c of changes.getByType('position')) {
      if (inner.has(c.id)) {
        moved[c.id] = inner.get(c.id)!.position
      }
    }
    // A terminator keeps a place of its own only once it is dragged; until then it follows the flow.
    for (const c of changes.getByType('position')) {
      if (isTerminal(c.id) && c.position) {
        moved[c.id] = c.position
      }
    }
    const dragged = changes
      .getByType('position')
      .filter((c) => c.dragging && c.position && !inner.has(c.id))
    if (dragged.length === 1) {
      const id = dragged[0].id
      const others = draft.nodes
        .filter((n) => n.id !== id)
        .map((n): Box => ({ ...moved[n.id], ...sizeOf(n.id) }))
      const snapped = snap(moved[id], sizeOf(id), others, { alt: alt() })
      moved[id] = snapped.pos
      last.current = { id, pos: snapped.pos }
      setGuides(snapped.guides)
    }
    // The drop reports the pointer's position; keep where the node snapped.
    for (const c of changes.getByType('position')) {
      if (!c.dragging && last.current?.id === c.id) {
        moved[c.id] = last.current.pos
        last.current = null
        setGuides([])
      }
    }
    // Only a move changes the arrangement: a size report from a render that is already stale must
    // not write the positions it saw back over newer ones.
    if (changes.getByType('position').length) {
      props.onPositions(moved)
    }
    const sized = changes.getByType('dimensions')
    if (sized.length) {
      setMeasured((m) => {
        const next = { ...m }
        for (const c of sized) {
          if (c.dimensions) {
            next[c.id] = c.dimensions
          }
        }
        return next
      })
    }
    // Start and End highlight when clicked; they are not workflow nodes, so the inspector stays out.
    const endPicks = changes
      .getByType('select')
      .filter((c) => isTerminal(c.id) && !toggling.current)
    if (endPicks.some((c) => c.selected)) {
      setPicked(endPicks.find((c) => c.selected)!.id)
      setGroup(new Set())
      props.onSelect(null)
    } else if (endPicks.some((c) => c.id === picked)) {
      setPicked(null)
    }
    const picks = changes.getByType('select').filter((c) => !isTerminal(c.id))
    if (picks.length && !endPicks.some((c) => c.selected)) {
      const next = new Set(group.size > 1 ? group : selected ? [selected] : [])
      for (const c of picks) {
        if (c.selected) {
          next.add(c.id)
        } else {
          next.delete(c.id)
        }
      }
      setGroup(next)
      if (next.size === 1) {
        props.onSelect([...next][0])
      } else if (selected && !next.has(selected)) {
        props.onSelect(null)
      } else if (next.size > 1 && selected) {
        props.onSelect(null)
      }
    }
  }

  const { box, wrapper, pickBox } = usePickBox({
    flow,
    optionsStore,
    draft,
    positions,
    sizeOf,
    toggling,
    setGroup,
    onSelect: props.onSelect
  })

  const onSizes = props.onSizes
  useEffect(() => {
    if (!ready) {
      return
    }
    onSizes(Object.fromEntries(draft.nodes.map((n) => [n.id, sizeOf(n.id)])))
  }, [ready, measured]) // eslint-disable-line react-hooks/exhaustive-deps

  const onEdgesChange = (changes: EdgeChangeset<FloatingFlowEdge>) => {
    const picked = changes.getByType('select').findLast((c) => c.selected)
    if (picked && group.size <= 1) {
      props.onSelect(picked.id)
    }
    // Removals arrive through onDelete, nodes and edges together.
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    const ref = event.dataTransfer.getData('application/x-orca-step')
    if (ref) {
      props.onDropStep(ref, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }))
    }
  }

  return (
    <div
      ref={wrapper}
      role="region"
      aria-label={t('planner.workflows.canvas.label', 'Workflow canvas')}
      className="relative size-full"
      onPointerDownCapture={pickBox}
      onContextMenu={(e) => e.preventDefault()}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        ariaLabelConfig={{
          'node.a11yDescription.default': t(
            'planner.workflows.canvas.nodeHelp',
            'Press enter or space to select a node. You can then use the arrow keys to move the node around. Press delete to remove it and escape to cancel.'
          ),
          'node.a11yDescription.keyboardDisabled': t(
            'planner.workflows.canvas.nodeHelpNoKeys',
            'Press enter or space to select a node. Press delete to remove it and escape to cancel.'
          ),
          'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) =>
            t(
              'planner.workflows.canvas.moved',
              'Moved selected node {{value0}}. New position, x: {{value1}}, y: {{value2}}',
              { value0: direction, value1: x, value2: y }
            ),
          'edge.a11yDescription.default': t(
            'planner.workflows.canvas.edgeHelp',
            'Press enter or space to select an edge. You can then press delete to remove it or escape to cancel.'
          ),
          'controls.ariaLabel': t('planner.workflows.canvas.controls', 'Canvas controls'),
          'controls.zoomIn.ariaLabel': t('planner.workflows.canvas.zoomIn', 'Zoom in'),
          'controls.zoomOut.ariaLabel': t('planner.workflows.canvas.zoomOut', 'Zoom out'),
          'controls.fitView.ariaLabel': t('planner.workflows.canvas.fit', 'Fit view'),
          'handle.ariaLabel': t('planner.workflows.canvas.handle', 'Handle')
        }}
        onNodeDragStart={() => props.onBeforeMove()}
        onSelectionDragStart={() => props.onBeforeMove()}
        onDelete={({ nodes: gone, edges: cut }) => {
          const ids = gone.map((n) => n.id).filter((id) => !isTerminal(id))
          const edges = cut.map((e) => e.id).filter((id) => !id.startsWith('__'))
          if (ids.length || edges.length) {
            props.onRemove(ids, edges)
          }
          setGroup(new Set())
        }}
        onPaneClick={() => (setGroup(new Set()), setPicked(null), props.onSelect(null))}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={(c) => c.source && c.target && props.onDraft(addEdge(draft, c.source, c.target))}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }}
        onDrop={onDrop}
        // A finger has to travel before a tap turns into a drag: taps select, swipes pan.
        nodeDragThreshold={8}
        connectOnClick
        fitView
        // Readable first: on a phone the flow starts at a legible zoom and you pan, rather than fit a speck.
        fitViewOptions={{ padding: 0.15, minZoom: 0.55, maxZoom: 1 }}
        // Low enough to show a whole A3 sheet on a small screen.
        minZoom={0.05}
        deleteKeyCode={['Backspace', 'Delete']}
        // Shift-click and Ctrl-click toggle a node in the group; Shift-drag still draws a box.
        multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
      >
        {/* Canvas grid: fine cells, with a stronger line every fifth one. */}
        <Background
          id="grid-minor"
          variant={BackgroundVariant.Lines}
          gap={20}
          className="print:hidden"
        />
        <Background
          id="grid-major"
          variant={BackgroundVariant.Lines}
          gap={100}
          color="var(--border)"
          // The second layer must not paint over the first.
          bgColor="transparent"
          className="print:hidden"
        />
        <Controls showInteractive={false} position="bottom-right" className="print:hidden" />
        <Legend />
        <AlignGuides />
      </ReactFlow>
      {box && (
        <div
          aria-hidden
          className="pointer-events-none absolute z-10 rounded-sm border border-callout-note bg-callout-note/10"
          style={{
            left: Math.min(box.x0, box.x1),
            top: Math.min(box.y0, box.y1),
            width: Math.abs(box.x1 - box.x0),
            height: Math.abs(box.y1 - box.y0)
          }}
        />
      )}
    </div>
  )
}
