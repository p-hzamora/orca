/** Where an edge meets its nodes: boxes, sides and outward directions in canvas coordinates. */
import { Position, type InternalNode } from '@xyflow/react'
import type { Point } from './model'

export type Box = { x: number; y: number; w: number; h: number }

export function box(node: InternalNode): Box {
  const { x, y } = node.internals.positionAbsolute
  return { x, y, w: node.measured.width ?? 0, h: node.measured.height ?? 0 }
}
export const asLayout = (b: Box) => ({ x: b.x, y: b.y, width: b.w, height: b.h })
export const OUT = {
  [Position.Top]: [0, -1],
  [Position.Bottom]: [0, 1],
  [Position.Left]: [-1, 0],
  [Position.Right]: [1, 0]
}
export const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y

export function point(b: Box, side: Position): [number, number] {
  switch (side) {
    case Position.Top:
      return [b.x + b.w / 2, b.y]
    case Position.Bottom:
      return [b.x + b.w / 2, b.y + b.h]
    case Position.Left:
      return [b.x, b.y + b.h / 2]
    case Position.Right:
      return [b.x + b.w, b.y + b.h / 2]
  }
}
