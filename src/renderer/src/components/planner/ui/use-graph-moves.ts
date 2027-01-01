import { useState } from 'react'
import type { Node } from '@xyflow/react'

type Positions = ReadonlyMap<string, Node['position']>
type History = { readonly past: readonly Positions[]; readonly future: readonly Positions[] }

const positionsOf = (nodes: readonly Node[]): Positions =>
  new Map(nodes.map((n) => [n.id, n.position]))

/** Undo and redo of the tasks the reader dragged. */
export function useGraphMoves(
  nodes: readonly Node[],
  setNodes: (update: (shown: Node[]) => Node[]) => void
): {
  /** Call when a drag starts, before anything moves. */
  readonly remember: () => void
  readonly undo?: () => void
  readonly redo?: () => void
} {
  const [{ past, future }, setHistory] = useState<History>({ past: [], future: [] })
  const show = (positions: Positions): void =>
    setNodes((shown) => shown.map((n) => ({ ...n, position: positions.get(n.id) ?? n.position })))
  const back = past.at(-1)
  const forward = future.at(-1)
  return {
    remember: () => setHistory({ past: [...past, positionsOf(nodes)], future: [] }),
    undo: back
      ? () => {
          show(back)
          setHistory({ past: past.slice(0, -1), future: [...future, positionsOf(nodes)] })
        }
      : undefined,
    redo: forward
      ? () => {
          show(forward)
          setHistory({ past: [...past, positionsOf(nodes)], future: future.slice(0, -1) })
        }
      : undefined
  }
}
