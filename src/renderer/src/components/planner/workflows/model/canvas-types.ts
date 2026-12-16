import type { Edge, Node } from '@xyflow/react'
import type { Decider, NodeKind, Profile } from '../../../../../../shared/planner/planner-types'
import type { Direction } from './model'
import type { Route } from './route'

// The canvas's node and edge shapes, shared by the layout code that builds them and the components that draw them.

/** `vertical`: the text runs upwards and the pill stands up, narrow along a horizontal flow. */
export type TerminalNodeData = { label: 'Start' | 'End'; vertical?: boolean }

export type TerminalFlowNode = Node<TerminalNodeData, 'terminal'>

export type FloatingEdgeData = {
  label: string | null
  tone: 'yes' | 'no' | 'plain'
  back: boolean
  /** The source is Start or a frame's entry or exit: the line leaves it with the flow. */
  sourceEnd?: boolean
  /** The target is End or a frame's entry or exit: the line enters it from behind. */
  targetEnd?: boolean
  /** An end is a Start or End the user placed: the line faces it from any side. */
  free?: boolean
  when: string
  direction: Direction
  onSelect: () => void
  /** False for the Start and End lines, which the editor draws on its own. */
  editable: boolean
  /** The only edge picked, so its handles show. */
  focused: boolean
  route?: Route
  /** A new route, or null to route automatically again. */
  onRoute: (route: Route | null) => void
  /** Before a drag changes the route, so the whole drag undoes in one step. */
  onRouteStart: () => void
}

export type FloatingFlowEdge = Edge<FloatingEdgeData, 'floating'>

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

export type PortNodeData = { side: 'in' | 'out'; vertical?: boolean }

export type PortFlowNode = Node<PortNodeData, 'port'>

export type StepNodeData = {
  label: string
  uses: string
  kind: NodeKind
  problem: boolean
  profile?: Profile | null
  decider?: Decider
  /** On a sub-workflow node: expand it in place. */
  onToggle?: () => void
  /** Drawn from a sub-workflow's expansion: shown, never edited. */
  inner?: boolean
}

export type StepFlowNode = Node<StepNodeData, 'step'>
