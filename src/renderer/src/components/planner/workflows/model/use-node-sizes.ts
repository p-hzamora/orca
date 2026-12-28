import { useState } from 'react'
import { isTerminal } from './canvas-places'
import { defaultSize, type Size } from './layout'
import type { Draft } from './model'
import type { GroupLayout } from './subflow-group'

export type Measured = Record<string, { width?: number; height?: number }>

/** Each node's size: its group's, as React Flow measured it, or the default until then. */
export function useNodeSizes(
  draft: Draft,
  groups: Record<string, GroupLayout>,
  terminal: Size
): {
  measured: Measured
  setMeasured: (update: (m: Measured) => Measured) => void
  sizeOf: (id: string) => Size
} {
  // React Flow measures each node once rendered; a controlled flow must hand the size back.
  const [measured, setMeasured] = useState<Measured>({})
  const sizeOf = (id: string): Size => {
    if (groups[id]) {
      return groups[id].size
    }
    const m = measured[id]
    if (m?.width && m.height) {
      return { width: m.width, height: m.height }
    }
    return isTerminal(id)
      ? terminal
      : defaultSize(draft.nodes.find((n) => n.id === id)?.kind ?? 'task')
  }
  return { measured, setMeasured, sizeOf }
}
