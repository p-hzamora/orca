/**
 * What a shared picture shows, taken from the canvas as drawn: every node, frame, port and
 * terminator with its box in flow coordinates, and every edge with the line it draws. Pure data,
 * so the renderer can be tested without a browser.
 */
import type { NodeKind } from '../../../../../../shared/planner/planner-types'
import type { Box } from '../model/layout'
import type { Point } from '../model/model'

export type SceneKind = NodeKind | 'terminal' | 'port' | 'group'
export type SceneNode = {
  id: string
  kind: SceneKind
  box: Box
  label: string
  uses?: string
  /** Profile and decider chips, as their words. */
  badges?: string[]
  /** How deep in expanded frames: 0 at the top. */
  depth: number
}
export type SceneEdge = {
  id: string
  points: Point[]
  label: string | null
  tone: 'yes' | 'no' | 'plain'
  back: boolean
}
export type Scene = { nodes: SceneNode[]; edges: SceneEdge[] }

/** The smallest box round every node and every line. */
export function sceneBounds(s: Scene): Box {
  const xs: number[] = []
  const ys: number[] = []
  for (const n of s.nodes) {
    xs.push(n.box.x, n.box.x + n.box.width)
    ys.push(n.box.y, n.box.y + n.box.height)
  }
  for (const e of s.edges) {
    for (const p of e.points) {
      xs.push(p.x)
      ys.push(p.y)
    }
  }
  if (!xs.length) {
    return { x: 0, y: 0, width: 0, height: 0 }
  }
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}
