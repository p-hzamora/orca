/**
 * A workflow as the editor holds it, and the two conversions the CLI needs: from
 * `workflow show --json`, and back to the YAML file `workflow create/edit --from` reads.
 * The diagram grammar mirrors orca-planner's shared/mermaid.py.
 */
import type {
  Param,
  StepDefinition,
  StepDefinitionEntry,
  Workflow,
  WorkflowShow
} from '../../../../../../shared/planner/planner-types'
import { translate } from '@/i18n/i18n'
import { ROLE_PREFIX, roleOf, type Draft, type DraftEdge, type DraftNode } from './model-types'

const NODE = /\s*([A-Za-z][\w-]*)(\(\([^()]*\)\)|\[\[[^\]]*\]\]|\[[^\]]*\]|\{[^}]*\})?/y
const ARROW = /\s*-->\s*(?:\|([^|]*)\|)?/y

/** Every edge of a flowchart, in order: `a --> b`, `a -->|label| b`, chains included; `[[sub]]` nodes too. */
export function parseEdges(diagram: string): DraftEdge[] {
  const edges: DraftEdge[] = []
  const lines = diagram.split('\n').slice(1)
  for (const line of lines) {
    let position = 0
    let previous: string | null = null
    let label: string | null = null
    for (;;) {
      NODE.lastIndex = position
      const node = NODE.exec(line)
      if (!node) {
        break
      }
      if (previous) {
        edges.push({ source: previous, target: node[1], label })
      }
      position = NODE.lastIndex
      ARROW.lastIndex = position
      const arrow = ARROW.exec(line)
      if (!arrow) {
        break
      }
      previous = node[1]
      label = arrow[1]?.trim() || null
      position = ARROW.lastIndex
    }
  }
  return edges
}

export function fromWorkflow(workflow: Workflow): Draft {
  return {
    id: workflow.id,
    description: workflow.description,
    params: workflow.params,
    inputs: workflow.inputs ?? [],
    outputs: workflow.outputs ?? [],
    nodes: Object.entries(workflow.nodes).map(([id, n]) => ({
      id,
      label: n.label || id,
      uses: n.uses,
      kind: n.kind,
      resolve: n.resolve,
      by: n.by ?? null,
      with: n.with_params ?? {},
      when: n.when ?? {},
      maxLoops: n.max_loops ?? null,
      outputs: n.outputs ?? {},
      worker: n.worker ?? null,
      variant: n.variant ?? null
    })),
    // Newer CLIs list the edges; older ones only draw them.
    edges:
      workflow.edges?.map((e) => ({
        source: e.source,
        target: e.target,
        label: e.label ?? null
      })) ?? parseEdges(workflow.diagram)
  }
}

export function emptyDraft(id: string): Draft {
  return {
    id,
    description: translate(
      'planner.workflows.emptyDescription',
      'Describe what this workflow delivers.'
    ),
    params: {},
    nodes: [],
    edges: []
  }
}

/**
 * Longest-path layers, top to bottom like `flowchart TD` (or left to right with 'LR');
 * each layer keeps the diagram's order and is centred on the widest one.
 */
export { layout } from './layout'

/**
 * The names a workflow can declare, read off its nodes so they need no typing: what some node
 * needs and none produces (`inputs`), and what some node produces (`outputs`).
 */
export function interfaceNames(
  draft: Draft,
  steps: StepDefinitionEntry[],
  workflows: WorkflowShow[]
): { inputs: string[]; outputs: string[] } {
  const needed = new Set<string>()
  const produced = new Set<string>()
  for (const node of draft.nodes) {
    const inner =
      node.kind === 'workflow'
        ? workflows.find((w) => w.workflow.id === node.uses.replace(/^workflow:/, '').split('@')[0])
            ?.workflow
        : undefined
    const io =
      inner ?? (node.kind === 'workflow' ? undefined : stepOf(node, steps, draft.params)?.step)
    for (const name of io?.inputs ?? []) {
      needed.add(name)
    }
    for (const name of io?.outputs ?? []) {
      produced.add(node.outputs[name] || name)
    }
  }
  return {
    inputs: [...needed].filter((n) => !produced.has(n)).sort(),
    outputs: [...produced].sort()
  }
}

/** A node ID for a new step, unique in the draft and valid for the diagram grammar. */
export function nodeId(stepId: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const base =
    stepId
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^[^a-z]+/, '') || 'node'
  if (!used.has(base)) {
    return base
  }
  for (let i = 2; ; i++) {
    if (!used.has(`${base}-${i}`)) {
      return `${base}-${i}`
    }
  }
}

export function nodeFromStep(step: StepDefinition, taken: Iterable<string>): DraftNode {
  return {
    id: nodeId(step.id, taken),
    label: step.id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    uses: `${step.id}@${step.version}`,
    kind: step.kind,
    resolve: null,
    by: null,
    with: {},
    when: {},
    maxLoops: null,
    outputs: {}
  }
}

export type Role = { role: string; variants: string[]; steps: StepDefinitionEntry[] }

/** Every role some step implements, with its variants, from `step list`. */
export function rolesOf(steps: StepDefinitionEntry[]): Role[] {
  const found = new Map<string, StepDefinitionEntry[]>()
  for (const e of steps) {
    if (e.step.implements) {
      found.set(e.step.implements, [...(found.get(e.step.implements) ?? []), e])
    }
  }
  return [...found]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([role, mine]) => ({
      role,
      steps: mine,
      variants: [...new Set(mine.map((e) => e.step.variant!))].sort()
    }))
}

/**
 * The step a node runs, as far as the editor can tell. For a role: the literal variant, or the
 * parameter's default, or else any variant (all of a role's variants have the same inputs and outputs).
 */
export function stepOf(
  node: Pick<DraftNode, 'uses' | 'variant'>,
  steps: StepDefinitionEntry[],
  params: Record<string, Param> = {}
): StepDefinitionEntry | undefined {
  const role = roleOf(node.uses)
  if (role === null) {
    return steps.find((s) => s.step.id === node.uses.split('@')[0])
  }
  const mine = steps.filter((s) => s.step.implements === role)
  const variant = node.variant?.startsWith('params.')
    ? params[node.variant.slice(7)]?.default
    : node.variant
  return mine.find((s) => s.step.variant === variant) ?? mine[0]
}

/** A node bound late: the step is chosen by variant when the task is created. */
export function nodeFromRole({ role, variants }: Role, taken: Iterable<string>): DraftNode {
  return {
    id: nodeId(role, taken),
    label: role.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    uses: `${ROLE_PREFIX}${role}`,
    kind: 'task',
    resolve: null,
    by: null,
    with: {},
    when: {},
    maxLoops: null,
    outputs: {},
    worker: null,
    variant: variants[0] ?? null
  }
}

/** A node that runs another saved workflow: `uses: workflow:ID@V`, labelled after it. */
export function nodeFromWorkflow(
  entry: Pick<WorkflowShow, 'workflow'>,
  taken: Iterable<string>,
  version = entry.workflow.version
): DraftNode {
  const { id } = entry.workflow
  return {
    id: nodeId(id, taken),
    label: id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    uses: `workflow:${id}@${version}`,
    kind: 'workflow',
    resolve: null,
    by: null,
    with: {},
    when: {},
    maxLoops: null,
    outputs: {}
  }
}

/** Who settles a decision node, as the editor shows it. */
export function decider(node: DraftNode): 'rule' | 'person' | 'agent' {
  if (node.resolve !== null) {
    return 'rule'
  }
  return node.by === 'agent' ? 'agent' : 'person'
}

/** Point a node at another version, or another step of the same kind. */
export function withStep(node: DraftNode, step: StepDefinition, version = step.version): DraftNode {
  const from = node.uses.replace(/^workflow:/, '').split('@')[0]
  const relabel = node.label === nodeFromStep({ ...step, id: from }, []).label
  return {
    ...node,
    uses: `${step.id}@${version}`,
    kind: step.kind,
    outputs: {},
    label: relabel ? nodeFromStep(step, []).label : node.label,
    with: from === step.id && node.kind !== 'workflow' ? node.with : {},
    variant: null
  }
}

/** Swap a step for a saved workflow: same ID and connections, now a sub-workflow node. */
export function withWorkflow(node: DraftNode, entry: Pick<WorkflowShow, 'workflow'>): DraftNode {
  const fresh = nodeFromWorkflow(entry, [])
  const from = node.uses.replace(/^workflow:/, '').split('@')[0]
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the id is read to derive the default label.
  const relabel = node.label === nodeFromStep({ id: from } as StepDefinition, []).label
  return { ...fresh, id: node.id, label: relabel ? fresh.label : node.label }
}

export * from './model-types'
export * from './model-graph'
export * from './model-yaml'
