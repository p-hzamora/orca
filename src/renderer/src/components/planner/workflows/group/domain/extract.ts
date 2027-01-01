import {
  interfaceNames,
  nodeFromWorkflow,
  removeElements,
  stepOf,
  type Draft,
  type DraftEdge,
  type DraftNode
} from '../../model/model'
import type { GroupCatalog } from './group-types'

const PARAM = /params\.([A-Za-z0-9_-]+)/g

export type Extraction = {
  workflow: Draft
  source: Draft
  subflow: string
  moved: string[]
  entries: DraftEdge[]
  exits: DraftEdge[]
}

function paramsRead(node: DraftNode): string[] {
  const texts = [...Object.values(node.with), node.resolve ?? '', node.variant ?? '']
  return texts.flatMap((t) => [...t.matchAll(PARAM)].map((m) => m[1]))
}

/** Moves `chosen` into a new workflow and leaves one sub-workflow node in its place. The caller checks `groupable` first. */
export function extract(
  draft: Draft,
  chosen: ReadonlySet<string>,
  opts: { id: string; description: string; catalog?: GroupCatalog }
): Extraction {
  const steps = opts.catalog?.steps ?? []
  const workflows = opts.catalog?.workflows ?? []
  const movedNodes = draft.nodes.filter((n) => chosen.has(n.id))
  const inside = new Set(movedNodes.map((n) => n.id))
  const edges = draft.edges
  const touches = (e: DraftEdge): boolean => inside.has(e.source) || inside.has(e.target)
  const entries = edges.filter((e) => !inside.has(e.source) && inside.has(e.target))
  const exits = edges.filter((e) => inside.has(e.source) && !inside.has(e.target))

  const read = new Set(movedNodes.flatMap(paramsRead))
  const names = Object.keys(draft.params).filter((name) => read.has(name))
  const params = Object.fromEntries(names.map((name) => [name, draft.params[name]]))
  const forwarded = Object.fromEntries(names.map((name) => [name, `params.${name}`]))

  const inner: Draft = {
    id: opts.id,
    description: opts.description,
    params,
    nodes: movedNodes,
    edges: edges.filter((e) => inside.has(e.source) && inside.has(e.target))
  }
  const found = interfaceNames(inner, steps, workflows)
  const wanted = new Set(draft.outputs ?? [])
  const queue = exits.map((e) => e.target)
  const reached = new Set<string>()
  while (queue.length) {
    const id = queue.pop()
    if (id === undefined || reached.has(id)) {
      continue
    }
    reached.add(id)
    queue.push(...edges.filter((e) => e.source === id).map((e) => e.target))
  }
  for (const node of draft.nodes.filter((n) => reached.has(n.id) && !inside.has(n.id))) {
    const ref = node.uses.replace(/^workflow:/, '').split('@')[0]
    const io =
      node.kind === 'workflow'
        ? workflows.find((w) => w.workflow.id === ref)?.workflow
        : stepOf(node, steps, draft.params)?.step
    for (const name of io?.inputs ?? []) {
      wanted.add(name)
    }
  }
  const outputs = found.outputs.filter((n) => wanted.has(n))
  const inputs = found.inputs.filter((n) => n !== 'request' && !outputs.includes(n))
  const workflow: Draft = { ...inner, inputs, outputs }

  const remaining = removeElements(draft, inside)
  const link = {
    workflow: {
      id: opts.id,
      version: 1,
      status: 'draft',
      description: opts.description,
      params: {},
      diagram: '',
      nodes: {}
    }
  }
  const subflow: DraftNode = {
    ...nodeFromWorkflow(
      link,
      remaining.nodes.map((n) => n.id),
      1
    ),
    with: forwarded
  }
  const first = draft.nodes.findIndex((n) => inside.has(n.id))
  const before = draft.nodes.slice(0, first).filter((n) => !inside.has(n.id)).length
  const nodes = [...remaining.nodes.slice(0, before), subflow, ...remaining.nodes.slice(before)]

  const seen = new Set<string>()
  const rewired: DraftEdge[] = []
  for (const e of edges) {
    if (inside.has(e.source) && inside.has(e.target)) {
      continue
    }
    const edge: DraftEdge = !touches(e)
      ? e
      : inside.has(e.target)
        ? { ...e, target: subflow.id }
        : { source: subflow.id, target: e.target, label: null }
    const key = `${edge.source}\u0000${edge.target}\u0000${edge.label ?? ''}`
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    rewired.push(edge)
  }

  return {
    workflow,
    source: { ...draft, nodes, edges: rewired },
    subflow: subflow.id,
    moved: movedNodes.map((n) => n.id),
    entries,
    exits
  }
}
