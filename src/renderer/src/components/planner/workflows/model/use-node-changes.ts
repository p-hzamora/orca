import type { NodeChangeset } from '@xyflow/react'
import { useRef, type RefObject } from 'react'
import { snap, useAlign } from '../align'
import { isTerminal, type FlowNode } from './canvas-places'
import type { Box, Size } from './layout'
import type { Draft, Point } from './model'
import type { Measured } from './use-node-sizes'

/** Applies React Flow's node changes: moves with alignment, measured sizes and picks. */
export function useNodeChanges(a: {
  draft: Draft
  nodes: FlowNode[]
  positions: Record<string, Point>
  sizeOf: (id: string) => Size
  selected: string | null
  group: Set<string>
  picked: string | null
  toggling: RefObject<boolean>
  setGroup: (g: Set<string>) => void
  setPicked: (id: string | null) => void
  setMeasured: (update: (m: Measured) => Measured) => void
  onPositions: (p: Record<string, Point>) => void
  onSelect: (id: string | null) => void
}): (changes: NodeChangeset<FlowNode>) => void {
  const { draft, nodes, positions, sizeOf, selected, group, picked, toggling } = a
  const { setGroup, setPicked, setMeasured, onPositions, onSelect } = a
  // Alignment while dragging: a node snaps to the centre lines of the others (Alt: no snap).
  const { setGuides, alt } = useAlign()
  const last = useRef<{ id: string; pos: Point } | null>(null)

  return (changes) => {
    const next = changes.applyTo(nodes)
    const moved = { ...positions }
    // Only the workflow's own nodes have a place of their own; a group's contents follow it.
    for (const n of next) {
      if (!isTerminal(n.id) && !n.parentId && n.type !== 'port' && n.type !== 'page') {
        moved[n.id] = n.position
      }
    }
    // A node or frame inside an expanded sub-workflow keeps where it was moved, by instance path,
    // relative to its frame.
    const inner = new Map(next.filter((n) => n.parentId && n.type !== 'port').map((n) => [n.id, n]))
    for (const c of changes.getByType('position')) {
      if (inner.has(c.id)) {
        moved[c.id] = inner.get(c.id)!.position
      }
    }
    // A terminator keeps a place of its own only once it is dragged; until then it follows the flow.
    for (const c of changes.getByType('position')) {
      if (isTerminal(c.id) && c.position) {
        moved[c.id] = c.position
      }
    }
    const dragged = changes
      .getByType('position')
      .filter((c) => c.dragging && c.position && !inner.has(c.id))
    if (dragged.length === 1) {
      const id = dragged[0].id
      const others = draft.nodes
        .filter((n) => n.id !== id)
        .map((n): Box => ({ ...moved[n.id], ...sizeOf(n.id) }))
      const snapped = snap(moved[id], sizeOf(id), others, { alt: alt() })
      moved[id] = snapped.pos
      last.current = { id, pos: snapped.pos }
      setGuides(snapped.guides)
    }
    // The drop reports the pointer's position; keep where the node snapped.
    for (const c of changes.getByType('position')) {
      if (!c.dragging && last.current?.id === c.id) {
        moved[c.id] = last.current.pos
        last.current = null
        setGuides([])
      }
    }
    // Only a move changes the arrangement: a size report from a render that is already stale must
    // not write the positions it saw back over newer ones.
    if (changes.getByType('position').length) {
      onPositions(moved)
    }
    const sized = changes.getByType('dimensions')
    if (sized.length) {
      setMeasured((m) => {
        const next = { ...m }
        for (const c of sized) {
          if (c.dimensions) {
            next[c.id] = c.dimensions
          }
        }
        return next
      })
    }
    // Start and End highlight when clicked; they are not workflow nodes, so the inspector stays out.
    const endPicks = changes
      .getByType('select')
      .filter((c) => isTerminal(c.id) && !toggling.current)
    if (endPicks.some((c) => c.selected)) {
      setPicked(endPicks.find((c) => c.selected)!.id)
      setGroup(new Set())
      onSelect(null)
    } else if (endPicks.some((c) => c.id === picked)) {
      setPicked(null)
    }
    const picks = changes.getByType('select').filter((c) => !isTerminal(c.id))
    if (picks.length && !endPicks.some((c) => c.selected)) {
      const next = new Set(group.size > 1 ? group : selected ? [selected] : [])
      for (const c of picks) {
        if (c.selected) {
          next.add(c.id)
        } else {
          next.delete(c.id)
        }
      }
      setGroup(next)
      if (next.size === 1) {
        onSelect([...next][0])
      } else if (selected && !next.has(selected)) {
        onSelect(null)
      } else if (next.size > 1 && selected) {
        onSelect(null)
      }
    }
  }
}
