import { describe, expect, it } from 'vitest'
import { orthogonal } from './route'

type Point = { x: number; y: number }
const orthogonalOnly = (pts: Point[]): boolean =>
  pts.slice(1).every((p, i) => p.x === pts[i].x || p.y === pts[i].y)

describe('orthogonal [new]', () => {
  it.each([
    ['no waypoints', []],
    ['one waypoint', [{ x: 200, y: 50 }]],
    [
      'two waypoints',
      [
        { x: 80, y: 40 },
        { x: 160, y: 120 }
      ]
    ]
  ])('draws only horizontal and vertical segments with %s', (_name, waypoints) => {
    const pts = orthogonal({ x: 0, y: 0 }, 'bottom', waypoints, { x: 300, y: 300 }, 'top')
    expect(orthogonalOnly(pts)).toBe(true)
    expect(pts[0]).toEqual({ x: 0, y: 0 })
    expect(pts.at(-1)).toEqual({ x: 300, y: 300 })
  })
})
