import { describe, expect, it } from 'vitest'
import { defaultSize, intersects, layout } from './layout'

type NodeKind = Parameters<typeof defaultSize>[0]
const node = (id: string, kind: NodeKind) => ({ id, kind })
const edge = (source: string, target: string, label: string | null = null) => ({
  source,
  target,
  label
})

// feature-tdd shaped: decision with a loop back to the first work node
const graph = {
  nodes: [
    node('a', 'task'),
    node('b', 'task'),
    node('c', 'task'),
    node('d', 'task'),
    node('e', 'decision'),
    node('f', 'task')
  ],
  edges: [
    edge('a', 'b'),
    edge('a', 'c'),
    edge('b', 'd'),
    edge('c', 'd'),
    edge('d', 'e'),
    edge('e', 'f', 'pass'),
    edge('e', 'b', 'retry')
  ]
}

describe('layout [new]', () => {
  it.each(['TB', 'LR'] as const)(
    '%s: no overlaps, forward edges advance, deterministic',
    (direction) => {
      const pos = layout(graph, direction)
      const boxes = graph.nodes.map((n) => ({ id: n.id, ...pos[n.id], ...defaultSize(n.kind) }))
      for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
          expect(intersects(a, b), `${a.id}/${b.id}`).toBe(false)
        }
      }
      const axis = direction === 'TB' ? 'y' : 'x'
      for (const e of graph.edges.filter((x) => x.label !== 'retry')) {
        expect(pos[e.target][axis]).toBeGreaterThan(pos[e.source][axis])
      }
      expect(layout(graph, direction)).toEqual(pos)
    }
  )
})
