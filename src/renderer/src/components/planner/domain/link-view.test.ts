import { describe, expect, it } from 'vitest'
import { buildLinkView, planLinksFromJson } from './link-view'

// Kind: new (link-view.ts does not exist yet). Codec: CLI plan JSON -> graph nodes/edges.
const LINKS_JSON = [
  { from_task: 'a', to_task: 'b', outputs: ['spec'], mode: 'after-output', metadata: {} },
  { from_task: 'b', to_task: 'c', outputs: [], mode: 'after-task', metadata: { note: 'x' } }
] as const

describe('buildLinkView [new]', () => {
  it('maps links from CLI JSON and ignores the mermaid text', () => {
    const plan = { mermaid: 'graph TD; z --> y', links: LINKS_JSON }
    expect(plan.mermaid).toContain('z')
    const links = planLinksFromJson(plan.links)
    const view = buildLinkView({ taskIds: ['a', 'b', 'c'], links })

    expect(view.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c'])
    expect(view.edges.map(({ from, to, outputs, mode }) => ({ from, to, outputs, mode }))).toEqual([
      { from: 'a', to: 'b', outputs: ['spec'], mode: 'after-output' },
      { from: 'b', to: 'c', outputs: [], mode: 'after-task' }
    ])
    expect(view.edges[1].metadata).toEqual({ note: 'x' })
    expect(view.edges.map((e) => e.id)).toEqual(['a->b', 'b->c'])
  })

  it('shows a lone task with no links as one node and no edges', () => {
    const view = buildLinkView({ taskIds: ['only'], links: [] })
    expect(view.nodes.map((n) => n.id)).toEqual(['only'])
    expect(view.edges).toEqual([])
  })
})
