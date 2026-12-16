/**
 * Sub-workflows on the canvas: a node that `uses: workflow:ID@V` can expand in place into a
 * framed group that draws the inner workflow, recursively.
 *
 * The inner graph is never composed here. It comes from `orca-planner workflow show REF
 * --expand all --json`, whose `mermaid` draws every nested workflow as a subgraph with its
 * nodes, their instance paths and the edges between them. That drawing is the only place the
 * CLI's JSON carries the composed graph, so `parseExpansion` reads it, and `level` only regroups
 * those edges per instance (an edge into a subgraph lands on the group).
 */
import { run } from '../../lib/planner-client'
import type { NodeKind, WorkflowShow } from '../../../../../../shared/planner/planner-types'
import type { DraftEdge, DraftNode } from './model'

/** One node the CLI drew, by its instance path (`build.review.check`). */
export type ExpandedNode = {
  path: string
  parent: string
  label: string
  uses: string
  kind: NodeKind
  variant?: string
}
/** One expanded sub-workflow (a Mermaid subgraph): its path and the version it runs. */
export type ExpandedGroup = { path: string; parent: string; uses: string }
export type Expansion = { nodes: ExpandedNode[]; groups: ExpandedGroup[]; edges: DraftEdge[] }

export const WORKFLOW_PREFIX = 'workflow:'

/** The version a `uses: workflow:ID@V` node runs, or null for a step node. */
export function workflowRef(uses: string): string | null {
  return uses.startsWith(WORKFLOW_PREFIX) ? uses.slice(WORKFLOW_PREFIX.length) : null
}

const SHAPES: [open: string, close: string, kind: NodeKind][] = [
  ['[[', ']]', 'workflow'],
  ['((', '))', 'approval'],
  ['[', ']', 'task'],
  ['{', '}', 'decision']
]
const NODE_LINE = /^([A-Za-z][\w-]*)(\[\[|\(\(|\[|\{)"(.*)"(\]\]|\)\)|\]|\})$/
const SUBGRAPH = /^subgraph\s+([A-Za-z][\w-]*)\s*\["(.*)"\]$/
const EDGE = /^([A-Za-z][\w-]*)\s*-->\s*(?:\|([^|]*)\|\s*)?([A-Za-z][\w-]*)$/
const unescape = (s: string) =>
  s
    .replace(/#quot;|&quot;/g, '"')
    .replace(/#35;/g, '#')
    .replace(/&amp;/g, '&')

/**
 * Read the diagram `workflow show --expand` returns. Nodes inside a subgraph carry their path as
 * the last line of their label; top-level nodes are keyed by their ID.
 */
export function parseExpansion(mermaid: string): Expansion {
  const nodes: ExpandedNode[] = []
  const groups: ExpandedGroup[] = []
  const pending: { source: string; target: string; label: string | null }[] = []
  const pathOf = new Map<string, string>()
  const stack: { id: string; path: string }[] = []
  const inside = () => stack.at(-1) ?? { id: '', path: '' }
  // An ID in a subgraph is its parent's ID, '__', then its own key.
  const keyOf = (id: string) => {
    const parent = inside()
    return parent.id && id.startsWith(`${parent.id}__`) ? id.slice(parent.id.length + 2) : id
  }
  const join = (parent: string, key: string) => (parent ? `${parent}.${key}` : key)

  for (const raw of mermaid.split('\n').slice(1)) {
    const line = raw.trim()
    if (!line) {
      continue
    }
    if (line === 'end') {
      stack.pop()
      continue
    }
    const sub = SUBGRAPH.exec(line)
    if (sub) {
      const parent = inside().path
      const path = join(parent, keyOf(sub[1]))
      groups.push({ path, parent, uses: `${WORKFLOW_PREFIX}${unescape(sub[2])}` })
      pathOf.set(sub[1], path)
      stack.push({ id: sub[1], path })
      continue
    }
    const node = NODE_LINE.exec(line)
    if (node) {
      const [, id, open, text] = node
      const kind = SHAPES.find(([o]) => o === open)?.[2] ?? 'task'
      const lines = unescape(text).split('<br/>')
      // A role node draws `role:ROLE` then `variant: KEY`: the second line is not the path.
      const at = lines.findIndex((l) => l.startsWith('variant: '))
      const variant = at === -1 ? null : lines[at].slice('variant: '.length)
      const parts = lines.filter((_, i) => i !== at)
      const parent = inside().path
      const path = parent && parts.length > 2 ? parts[2] : join(parent, keyOf(id))
      const ref = parts[1] ?? ''
      nodes.push({
        path,
        parent,
        label: parts[0],
        uses: kind === 'workflow' ? `${WORKFLOW_PREFIX}${ref}` : ref,
        kind,
        ...(variant && { variant })
      })
      pathOf.set(id, path)
      continue
    }
    const edge = EDGE.exec(line)
    if (edge) {
      pending.push({ source: edge[1], target: edge[3], label: edge[2]?.trim() || null })
    }
  }
  const edges = pending
    .filter((e) => pathOf.has(e.source) && pathOf.has(e.target))
    .map((e) => ({ source: pathOf.get(e.source)!, target: pathOf.get(e.target)!, label: e.label }))
  return { nodes, groups, edges }
}

/** The same expansion seen from a node `prefix` of the workflow that uses it. */
export function rebase(exp: Expansion, prefix: string): Expansion {
  const at = (p: string) => (p ? `${prefix}.${p}` : prefix)
  return {
    nodes: exp.nodes.map((n) => ({ ...n, path: at(n.path), parent: at(n.parent) })),
    groups: exp.groups.map((g) => ({ ...g, path: at(g.path), parent: at(g.parent) })),
    edges: exp.edges.map((e) => ({ ...e, source: at(e.source), target: at(e.target) }))
  }
}

/** The CLI call that draws a workflow version with every sub-workflow expanded. */
export function expansionArgs(ref: string): string[] {
  return ['workflow', 'show', ref, '--expand', 'all']
}

export async function loadExpansion(ref: string): Promise<Expansion> {
  const shown = await run<WorkflowShow>(expansionArgs(ref))
  return parseExpansion(shown.mermaid ?? '')
}

/** The ancestor of `path` that is a direct child of `instance`, or null outside it. */
function lift(path: string, instance: string): string | null {
  const rest = instance
    ? path.startsWith(`${instance}.`)
      ? path.slice(instance.length + 1)
      : null
    : path
  if (rest === null) {
    return null
  }
  const key = rest.split('.')[0]
  return instance ? `${instance}.${key}` : key
}

export type LevelItem = DraftNode & { path: string }

/**
 * One instance's own graph: its nodes and sub-workflows (as nodes), and the CLI's edges lifted to
 * that level, so an edge into or out of a subgraph meets the group.
 */
export function level(
  exp: Expansion,
  instance: string
): { nodes: LevelItem[]; edges: DraftEdge[] } {
  const item = (path: string, label: string, uses: string, kind: NodeKind): LevelItem => ({
    id: path,
    path,
    label,
    uses,
    kind,
    resolve: null,
    by: null,
    with: {},
    when: {},
    maxLoops: null,
    outputs: {}
  })
  const nodes = [
    ...exp.nodes
      .filter((n) => n.parent === instance)
      .map((n) => item(n.path, n.label, n.uses, n.kind)),
    ...exp.groups
      .filter((g) => g.parent === instance)
      .map((g) => item(g.path, g.path.split('.').at(-1)!, g.uses, 'workflow'))
  ]
  const edges: DraftEdge[] = []
  const seen = new Set<string>()
  for (const e of exp.edges) {
    const source = lift(e.source, instance)
    const target = lift(e.target, instance)
    if (!source || !target || source === target) {
      continue
    }
    const id = `${source}->${target}`
    if (seen.has(id)) {
      continue
    }
    seen.add(id)
    edges.push({ source, target, label: source === e.source ? e.label : null })
  }
  return { nodes, edges }
}

// ---------------------------------------------------------------------------------------------
// Expand / collapse state: a set of instance paths, display only (never written to the workflow).

/** Expand a path, or collapse it together with everything expanded inside it. */
export function toggle(expanded: ReadonlySet<string>, path: string): Set<string> {
  const next = new Set(expanded)
  if (!next.has(path)) {
    return next.add(path)
  }
  for (const p of expanded) {
    if (p === path || p.startsWith(`${path}.`)) {
      next.delete(p)
    }
  }
  return next
}

/** Drop paths whose top-level node is gone or no longer uses a workflow. */
export function prune(
  expanded: ReadonlySet<string>,
  nodes: Pick<DraftNode, 'id' | 'kind'>[]
): Set<string> {
  const subflows = new Set(nodes.filter((n) => n.kind === 'workflow').map((n) => n.id))
  return new Set([...expanded].filter((p) => subflows.has(p.split('.')[0])))
}

/** The workflow versions to draw: one CLI call each, for the expanded top-level nodes. */
export function refsToLoad(
  expanded: ReadonlySet<string>,
  nodes: Pick<DraftNode, 'id' | 'uses'>[]
): string[] {
  const refs = nodes.filter((n) => expanded.has(n.id)).map((n) => workflowRef(n.uses))
  return [...new Set(refs.filter((r): r is string => !!r))]
}
