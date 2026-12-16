/**
 * Making room: when a node changes size (a sub-workflow expanded or collapsed in place), the
 * nodes beyond it move by as much as it grew, so the arrangement the user made is kept and
 * nothing overlaps. Pure.
 */
import type { Box, Size } from './layout'
import type { Point } from './model'

/**
 * Where every node goes when `id` changes from `from` to `to`, its top-left corner fixed: nodes
 * right of its old right edge move by the change in width, nodes below its old bottom by the
 * change in height. Shrinking moves them back the same way.
 */
export function makeRoom(
  boxes: Record<string, Box>,
  id: string,
  from: Size,
  to: Size
): Record<string, Point> {
  const g = boxes[id]
  const dx = to.width - from.width
  const dy = to.height - from.height
  return Object.fromEntries(
    Object.entries(boxes).map(([k, b]) => {
      if (k === id || !g) {
        return [k, { x: b.x, y: b.y }]
      }
      return [
        k,
        {
          x: b.x >= g.x + from.width ? b.x + dx : b.x,
          y: b.y >= g.y + from.height ? b.y + dy : b.y
        }
      ]
    })
  )
}
