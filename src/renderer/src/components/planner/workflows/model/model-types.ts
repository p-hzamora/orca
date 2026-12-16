/** The shapes of a draft workflow, shared by the model's modules. */
import type {
  NodeKind,
  Param,
  Worker,
  WorkflowShow
} from '../../../../../../shared/planner/planner-types'

export type DraftNode = {
  id: string
  label: string
  uses: string
  kind: NodeKind
  resolve: string | null
  /** Who settles an open decision at run time; null means a person (the CLI default). */
  by: 'person' | 'agent' | null
  with: Record<string, string>
  /** What each outgoing branch means, by label: the agent reads it in the decision brief. */
  when: Record<string, string>
  /** How often a branch that loops back may be taken; null means the CLI default (3). */
  maxLoops: number | null
  /** On a sub-workflow node: renames of the inner workflow's outputs, `{INNER: OUTER}`. */
  outputs: Record<string, string>
  /** Overrides the step's worker suggestion, wholesale. */
  worker?: Worker | null
  /** On a `role:` node: the variant key, or `params.NAME`. */
  variant?: string | null
}

/** Decisions and approvals: the nodes whose outgoing edges are named branches. */
export const isGate = (kind: NodeKind | 'terminal' | undefined) =>
  kind === 'decision' || kind === 'approval'

export type DraftEdge = { source: string; target: string; label: string | null }

export type Draft = {
  id: string
  description: string
  params: Record<string, Param>
  nodes: DraftNode[]
  edges: DraftEdge[]
  /** Names the workflow needs from, and publishes to, a workflow that runs it. */
  inputs?: string[]
  outputs?: string[]
}

export type Point = { x: number; y: number }

/** How the canvas lays the flow out: top to bottom, or left to right. Display only. */
export type Direction = 'TB' | 'LR'

export const NODE_ID = /^[a-z][a-z0-9_-]*$/

export const ROLE_PREFIX = 'role:'

/** The role a `uses: role:ROLE` node asks for, or null for a pinned step or sub-workflow. */
export function roleOf(uses: string): string | null {
  return uses.startsWith(ROLE_PREFIX) ? uses.slice(ROLE_PREFIX.length) : null
}

/** A stable empty list for an optional `workflows` prop. */
export const NO_WORKFLOWS: WorkflowShow[] = []
