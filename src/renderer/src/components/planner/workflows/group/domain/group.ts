import { backEdges, END, isGate, START, type Draft } from '../../model/model'
import type { GroupRefusal } from './group-types'

export const WORKFLOW_ID = /^[a-z][a-z0-9-]*$/

export type GroupCheck = { ok: true } | { ok: false; reason: GroupRefusal }

const refuse = (reason: GroupRefusal): GroupCheck => ({ ok: false, reason })

/** Is the selection expressible as one sub-workflow node? The first refusal, in a fixed order. */
export function groupable(
  draft: Pick<Draft, 'nodes' | 'edges'>,
  selection: Iterable<string>
): GroupCheck {
  const chosen = new Set(selection)
  if (!chosen.size) {
    return refuse('empty')
  }
  if (chosen.has(START) || chosen.has(END)) {
    return refuse('contains-start-end')
  }
  const inside = new Set(draft.nodes.filter((n) => chosen.has(n.id)).map((n) => n.id))
  if (!inside.size) {
    return refuse('empty')
  }

  const seen = new Set<string>()
  const stack = [[...inside][0]]
  while (stack.length) {
    const id = stack.pop()
    if (id === undefined || seen.has(id)) {
      continue
    }
    seen.add(id)
    for (const e of draft.edges) {
      if (!inside.has(e.source) || !inside.has(e.target)) {
        continue
      }
      if (e.source === id) {
        stack.push(e.target)
      } else if (e.target === id) {
        stack.push(e.source)
      }
    }
  }
  if (seen.size !== inside.size) {
    return refuse('not-connected')
  }

  const kind = new Map(draft.nodes.map((n) => [n.id, n.kind]))
  const exits = draft.edges.filter((e) => inside.has(e.source) && !inside.has(e.target))
  const targets = new Set(exits.map((e) => e.target))
  if (targets.size > 1 && exits.some((e) => e.label && isGate(kind.get(e.source)))) {
    return refuse('ambiguous-branch')
  }

  for (const key of backEdges(draft)) {
    const edge = draft.edges.find((e) => `${e.source}->${e.target}` === key)
    if (edge && inside.has(edge.source) !== inside.has(edge.target)) {
      return refuse('crosses-loop')
    }
  }
  return { ok: true }
}

/** `<source>-part`, then `-part-2`, ...: the first that is not the source and not taken. */
export function suggestWorkflowId(sourceId: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  const clean = sourceId
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  const base = !clean ? 'w' : /^[a-z]/.test(clean) ? clean : `w-${clean}`
  for (let i = 1; ; i++) {
    const candidate = i === 1 ? `${base}-part` : `${base}-part-${i}`
    if (candidate !== sourceId && !used.has(candidate)) {
      return candidate
    }
  }
}
