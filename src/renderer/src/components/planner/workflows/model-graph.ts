/** Edges, loops and cycles of a draft, and the Start and End terminators drawn around it. */
import type { NodeKind } from '../../../../../shared/planner/planner-types'
import { isGate, type Draft, type DraftEdge, type DraftNode } from './model-types'

/** A label the grammar accepts inside its shape: no brackets, braces, parens or pipes. */
export function cleanLabel(label: string): string {
  return label.replace(/[[\]{}()|]/g, '').trim() || 'Untitled'
}

export function shape(node: DraftNode): string {
  const label = cleanLabel(node.label)
  if (node.kind === 'approval') {
    return `((${label}))`
  }
  if (node.kind === 'decision') {
    return `{${label}}`
  }
  if (node.kind === 'workflow') {
    return `[[${label}]]`
  }
  return `[${label}]`
}

export function addEdge(draft: Draft, source: string, target: string): Draft {
  if (source === target) {
    return draft
  }
  if (draft.edges.some((e) => e.source === source && e.target === target)) {
    return draft
  }
  const from = draft.nodes.find((n) => n.id === source)
  // Every edge out of a decision is a branch, and the CLI needs its name. An edge back to an
  // earlier node is a loop, which only a labelled gate branch may be.
  const edge: { source: string; target: string; label: string | null } = {
    source,
    target,
    label: null
  }
  // Would it loop if it were a branch? Only gate branches can, so ask with a stand-in label.
  const back =
    isGate(from?.kind) &&
    backEdges({ ...draft, edges: [...draft.edges, { ...edge, label: '?' }] }).has(
      `${source}->${target}`
    )
  if (from?.kind === 'decision') {
    edge.label = back ? 'retry' : target
  } else if (from?.kind === 'approval' && back) {
    edge.label = 'rejected'
  }
  return { ...draft, edges: [...draft.edges, edge] }
}

/**
 * Edges that go back to an earlier node (`source->target`): the loops. Same rule as the
 * CLI's shared/graph.py: plain edges always stay; labelled gate branches join one by one,
 * those pointing to a node drawn later first, and a branch that would close a cycle loops.
 */
export function backEdges(draft: {
  nodes: { id: string; kind: NodeKind | 'terminal' }[]
  edges: DraftEdge[]
}): Set<string> {
  const kind = new Map(draft.nodes.map((n) => [n.id, n.kind]))
  const order = new Map(draft.nodes.map((n, i) => [n.id, i]))
  const next = new Map<string, Set<string>>()
  const link = (s: string, t: string) => (next.get(s) ?? next.set(s, new Set()).get(s)!).add(t)
  const reaches = (start: string, goal: string) => {
    const seen = new Set<string>()
    const stack = [start]
    while (stack.length) {
      const node = stack.pop()!
      if (node === goal) {
        return true
      }
      if (seen.has(node)) {
        continue
      }
      seen.add(node)
      stack.push(...(next.get(node) ?? []))
    }
    return false
  }
  const branches: DraftEdge[] = []
  for (const e of draft.edges) {
    if (e.label && isGate(kind.get(e.source))) {
      branches.push(e)
    } else {
      link(e.source, e.target)
    }
  }
  const rank = (id: string) => order.get(id) ?? order.size
  const backwards = (e: DraftEdge) => (rank(e.target) < rank(e.source) ? 1 : 0)
  branches.sort((a, b) => backwards(a) - backwards(b))
  const found = new Set<string>()
  for (const e of branches) {
    if (reaches(e.target, e.source)) {
      found.add(`${e.source}->${e.target}`)
    } else {
      link(e.source, e.target)
    }
  }
  return found
}

/** Nodes still on a cycle once the loop branches are set aside: a cycle the CLI refuses. */
export function onCycle(draft: Pick<Draft, 'nodes' | 'edges'>): Set<string> {
  const back = backEdges(draft)
  const next = new Map<string, string[]>()
  for (const e of draft.edges) {
    if (!back.has(`${e.source}->${e.target}`)) {
      next.set(e.source, [...(next.get(e.source) ?? []), e.target])
    }
  }
  const reaches = (start: string, goal: string) => {
    const seen = new Set<string>()
    const stack = [start]
    while (stack.length) {
      const node = stack.pop()!
      if (node === goal) {
        return true
      }
      if (!seen.has(node)) {
        seen.add(node)
        stack.push(...(next.get(node) ?? []))
      }
    }
    return false
  }
  return new Set(
    draft.nodes.filter((n) => (next.get(n.id) ?? []).some((t) => reaches(t, n.id))).map((n) => n.id)
  )
}

/** How a branch label reads: a yes-like label passes, a no-like label fails. */
export function tone(label: string | null): 'yes' | 'no' | 'plain' {
  if (!label) {
    return 'plain'
  }
  const l = label.toLowerCase()
  if (/^(yes|y|pass(ed)?|ok|approved?|true|success|done|green|accept(ed)?)$/.test(l)) {
    return 'yes'
  }
  if (/^(no|n|fail(ed)?|ko|reject(ed)?|false|error|red|retry|fix)$/.test(l)) {
    return 'no'
  }
  return 'plain'
}

export function removeNode(draft: Draft, id: string): Draft {
  return {
    ...draft,
    nodes: draft.nodes.filter((n) => n.id !== id),
    edges: draft.edges.filter((e) => e.source !== id && e.target !== id)
  }
}

/** Removes nodes (with every edge that touches them) and edges (`source->target`) in one edit. */
export function removeElements(
  draft: Draft,
  nodes: Iterable<string>,
  edges: Iterable<string> = []
): Draft {
  const gone = new Set(nodes)
  const cut = new Set(edges)
  return {
    ...draft,
    nodes: draft.nodes.filter((n) => !gone.has(n.id)),
    edges: draft.edges.filter(
      (e) => !gone.has(e.source) && !gone.has(e.target) && !cut.has(`${e.source}->${e.target}`)
    )
  }
}

export const START = '__start'
export const END = '__end'

/** The ID of the line between Start or End and a node: the key its route is kept under. */
export const terminalEdgeId = (source: string, target: string) => `${source}->${target}`

/** Nodes with no predecessor and nodes with no successor, loop edges ignored. Display only. */
export function terminals(draft: Pick<Draft, 'nodes' | 'edges'>): {
  starts: string[]
  ends: string[]
} {
  const back = backEdges(draft)
  const forward = draft.edges.filter((e) => !back.has(`${e.source}->${e.target}`))
  const sources = new Set(forward.map((e) => e.source))
  const targets = new Set(forward.map((e) => e.target))
  return {
    starts: draft.nodes.filter((n) => !targets.has(n.id)).map((n) => n.id),
    ends: draft.nodes.filter((n) => !sources.has(n.id)).map((n) => n.id)
  }
}
