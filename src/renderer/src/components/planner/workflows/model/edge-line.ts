/* oxlint-disable typescript/consistent-type-assertions -- SAFETY: React Flow's Position and route Side are the same four strings. */
import { getSmoothStepPath, type Position } from '@xyflow/react'
import type { FloatingFlowEdge } from './canvas-types'
import { asLayout, OUT, point, same, type box } from './edge-geometry'
import type { Point } from './model'
import {
  autoSides,
  orthogonal,
  pathPoints,
  roundedPath,
  straighten,
  STUB,
  type Side
} from './route'
import { midpoint, pointBack } from './route-edit'

type EdgeBox = ReturnType<typeof box>

export type EdgeLine = {
  /** The line as drawn, corner by corner. */
  line: Point[]
  path: string
  labelX: number
  labelY: number
  start: Point
  end: Point
  sourceSide: Side
  targetSide: Side
  onStub: (p: Point, o: Point, out: number[]) => boolean
}

/** Where an edge runs between two nodes: along the user's bends, or the automatic route. */
export function edgeLine(
  a: EdgeBox,
  b: EdgeBox,
  data: NonNullable<FloatingFlowEdge['data']>
): EdgeLine {
  const route = data.route ?? {}
  // A loop leaves and re-enters on the outer side, so it does not run back through the flow.
  const [autoSource, autoTarget] = autoSides(asLayout(a), asLayout(b), data.direction, {
    back: data.back,
    sourceEnd: data.sourceEnd,
    targetEnd: data.targetEnd,
    free: data.free
  })
  const sourceSide = (route.source ?? autoSource) as Position
  const targetSide = (route.target ?? autoTarget) as Position
  const [sourceX, sourceY] = point(a, sourceSide)
  const [targetX, targetY] = point(b, targetSide)
  // A branch bends just after its gate and carries its label on the last stretch, right before
  // the target, in the room the layout leaves there: labels never sit on nodes or on the bends.
  const branch = !!data.label && !data.back
  const [ox, oy] = OUT[sourceSide]
  const [ix, iy] = OUT[targetSide]
  const step = {
    sourceX,
    sourceY,
    sourcePosition: sourceSide,
    targetX,
    targetY,
    targetPosition: targetSide,
    offset: data.back ? 36 : 18,
    ...(branch && (ox ? { centerX: sourceX + ox * 16 } : { centerY: sourceY + oy * 16 }))
  }
  const start = { x: sourceX, y: sourceY }
  const end = { x: targetX, y: targetY }
  // The short straight run out of a side (16 px for a shaped line, up to 36 for an automatic
  // one) is part of attaching to that side, not a bend the user would move.
  const onStub = (p: Point, o: Point, [dx, dy]: number[]) => {
    const k = (p.x - o.x) * dx + (p.y - o.y) * dy
    return k > 0 && k <= 2 * STUB + 4 && same(p, { x: o.x + dx * k, y: o.y + dy * k })
  }
  const manual = !!route.points?.length
  // The line as drawn, corner by corner: through the user's bends, or the automatic route.
  const line = manual
    ? orthogonal(start, sourceSide as Side, route.points!, end, targetSide as Side, true)
    : straighten(pathPoints(getSmoothStepPath({ ...step, borderRadius: 0 })[0]))
  let path: string, labelX: number, labelY: number
  if (manual) {
    path = roundedPath(line, 10)
    const at = branch ? pointBack(line, ix ? 44 : 24) : midpoint(line)
    ;[labelX, labelY] = [at.x, at.y]
  } else {
    // Drawn from the straightened corners, so an automatic route shows no sliver jogs either.
    path = roundedPath(line, 10)
    const [, midX, midY] = getSmoothStepPath({ ...step, borderRadius: 10 })
    ;[labelX, labelY] = branch ? [targetX + ix * 44, targetY + iy * 24] : [midX, midY]
  }
  return {
    line,
    path,
    labelX,
    labelY,
    start,
    end,
    sourceSide: sourceSide as Side,
    targetSide: targetSide as Side,
    onStub
  }
}
