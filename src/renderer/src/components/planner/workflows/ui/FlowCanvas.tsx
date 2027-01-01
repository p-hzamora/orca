import {
  ConnectionMode,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  useReactFlowStoreApi,
  type EdgeChangeset
} from '@xyflow/react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { useTranslate } from '@/i18n/use-translate'
import { FloatingEdge } from './FloatingEdge'
import { type Size, type TerminalText, terminalSize } from '../model/layout'
import { Legend } from './Legend'
import { addEdge, terminals, type Direction, type Draft, type Point } from '../model/model'
import type { Route, Routes } from '../model/route'
import { AlignGuides, AlignProvider } from '../align'
import type { GroupLayout } from '../model/subflow-group'
import type { PageSpec } from '../page/page'
import { stepDropHandlers, usePickBox, useFraming } from '../model/use-canvas-gestures'
import { canvasAriaLabels } from '../../ui/canvas-aria'
import { CanvasGrid } from '../../ui/FlowGrid'
import { buildNodes } from '../model/canvas-nodes'
import { buildEdges } from '../model/canvas-edges'
import { isTerminal, pageOutline, terminalPlaces } from '../model/canvas-places'
import { useNodeChanges } from '../model/use-node-changes'
import { useNodeSizes } from '../model/use-node-sizes'
import { PageNode } from '../page/PageNode'
import { PickBox } from './canvas-backdrop'
import { StepNode } from './StepNode'
import { GroupNode, PortNode } from './SubflowNode'
import { TerminalNode } from './TerminalNode'
import { useCanvasExtras, type CanvasExtras } from '../wiring/use-canvas-extras'
import type { FloatingFlowEdge } from '../model/canvas-types'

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
  steps: StepDefinitionEntry[]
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
  /** The Select tool is on: steps can be dragged, and a drag on the empty canvas picks with a box. */
  selecting: boolean
  /** The floating tools, drawn over the canvas. */
  tools?: React.ReactNode
  /** Share's scene reader, the picked nodes and the group menu request. */
  extras?: CanvasExtras
  /** A pointer press on the canvas. React Flow swallows the press's later events, so popovers outside it cannot see an outside click. */
  onPress?: () => void
}

export function FlowCanvas(props: Props): React.JSX.Element {
  return (
    <AlignProvider>
      <Canvas {...props} />
    </AlignProvider>
  )
}

/** A press on the empty canvas: with the Select tool its box must not pick Start or End instead of the steps. */
function startsBox({ target }: React.PointerEvent): boolean {
  return !(target instanceof Element && target.closest('.react-flow__node'))
}

/** Takes focus from the search box, so M and S reach the tools; a press in a node's menu keeps its own. */
function takeFocus({ target, currentTarget }: React.PointerEvent<HTMLDivElement>): void {
  if (
    target instanceof Element &&
    currentTarget.contains(target) &&
    !currentTarget.contains(document.activeElement)
  ) {
    currentTarget.focus({ preventScroll: true })
  }
}

function Canvas(props: Props): React.JSX.Element {
  const t = useTranslate()
  const { draft, steps, direction, positions, selected, flagged, selecting } = props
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
  const { groups, onToggle, page } = props
  const text = props.terminalText ?? 'horizontal'
  const vertical = text === 'vertical'
  const TERMINAL = terminalSize(text)
  const { measured, setMeasured, sizeOf } = useNodeSizes(draft, groups, TERMINAL)

  // Start and End terminators, placed beyond the first and last nodes of the flow; they follow
  // the arrangement until the user drags one, and are never part of the workflow.
  const ends = useMemo(() => terminals(draft), [draft])
  const terminalAt = terminalPlaces({ draft, positions, sizeOf, direction, TERMINAL, ends })
  const outline = pageOutline({
    page: page ?? null,
    draft,
    positions,
    sizeOf,
    terminalAt,
    TERMINAL
  })

  const { onFit } = props
  const outlineScale = outline ? outline.scale : null
  useEffect(() => onFit?.(outlineScale), [onFit, outlineScale])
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

  const onNodesChange = useNodeChanges({
    draft,
    nodes,
    positions,
    sizeOf,
    selected,
    group,
    picked,
    toggling,
    setGroup,
    setPicked,
    setMeasured,
    onPositions: props.onPositions,
    onSelect
  })

  const onRightClick = useCanvasExtras(props.extras, edges, group)

  const { box, wrapper, pickBox } = usePickBox({
    onRightClick,
    flow,
    optionsStore,
    draft,
    positions,
    sizeOf,
    setToggling: (on) => {
      toggling.current = on
    },
    setGroup,
    onSelect: props.onSelect
  })

  const reportSizes = useEffectEvent(() =>
    props.onSizes(Object.fromEntries(draft.nodes.map((n) => [n.id, sizeOf(n.id)])))
  )
  useEffect(() => {
    if (ready) {
      reportSizes()
    }
  }, [ready, measured])

  const onEdgesChange = (changes: EdgeChangeset<FloatingFlowEdge>) => {
    const picked = changes.getByType('select').findLast((c) => c.selected)
    if (picked && group.size <= 1) {
      props.onSelect(picked.id)
    }
    // Removals arrive through onDelete, nodes and edges together.
  }

  return (
    <div
      ref={wrapper}
      role="region"
      aria-label={t('planner.workflows.canvas.label', 'Workflow canvas')}
      tabIndex={-1}
      className="relative size-full outline-none"
      onPointerDownCapture={(event) => {
        props.onPress?.()
        pickBox(event)
        toggling.current = toggling.current || (selecting && startsBox(event))
        takeFocus(event)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        ariaLabelConfig={canvasAriaLabels(t)}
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
        {...stepDropHandlers(flow, props.onDropStep)}
        // A finger has to travel before a tap turns into a drag: taps select, swipes pan.
        nodeDragThreshold={8}
        nodesDraggable={selecting}
        selectionOnDrag={selecting}
        selectionMode={SelectionMode.Partial}
        // With the Select tool the middle button still moves the view; the right one draws a box in both.
        panOnDrag={selecting ? [1] : true}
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
        <CanvasGrid />
        <Legend />
        <AlignGuides />
        {props.tools}
      </ReactFlow>
      {box && <PickBox box={box} />}
    </div>
  )
}
