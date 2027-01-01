// Kind: new. SVG export structure must match the GUI export (acceptance criterion 2).
// The module loads through import.meta.glob so a missing file fails each test on its own assertion.
import { describe, expect, it } from 'vitest'

type Box = { x: number; y: number; width: number; height: number }
type SceneNode = {
  id: string
  kind: string
  box: Box
  label: string
  uses?: string
  badges?: string[]
  depth: number
}
type SceneEdge = {
  id: string
  points: { x: number; y: number }[]
  label: string | null
  tone: string
  back: boolean
}
type Scene = { nodes: SceneNode[]; edges: SceneEdge[] }
type RenderSvg = (scene: Scene) => string

const files = import.meta.glob('./svg.ts')

async function loadRenderSvg(): Promise<RenderSvg> {
  const load = files['./svg.ts']
  expect(load, 'share/svg.ts exists').toBeDefined()
  const mod: unknown = load ? await load() : {}
  const fn = typeof mod === 'object' && mod !== null ? Reflect.get(mod, 'renderSvg') : undefined
  expect(typeof fn, 'svg.ts exports renderSvg').toBe('function')
  return (scene) => String(Reflect.apply(fn, undefined, [scene]))
}

const scene: Scene = {
  nodes: [
    {
      id: 'grp',
      kind: 'group',
      box: { x: 0, y: 0, width: 900, height: 400 },
      label: 'Build',
      uses: 'workflow:feature-tdd@1',
      depth: 0
    },
    {
      id: 'grp::in',
      kind: 'port',
      box: { x: 20, y: 60, width: 56, height: 22 },
      label: 'entry',
      depth: 1
    },
    {
      id: 'a',
      kind: 'task',
      box: { x: 100, y: 50, width: 176, height: 52 },
      label: 'Intake',
      uses: 'intake@1',
      badges: ['verify'],
      depth: 1
    },
    {
      id: 'b',
      kind: 'decision',
      box: { x: 320, y: 40, width: 192, height: 104 },
      label: 'Ship?',
      uses: 'delivery@1',
      badges: ['rule'],
      depth: 1
    },
    {
      id: 'c',
      kind: 'approval',
      box: { x: 560, y: 50, width: 192, height: 52 },
      label: 'Approve',
      uses: 'approve@1',
      depth: 1
    },
    {
      id: 'd',
      kind: 'workflow',
      box: { x: 100, y: 200, width: 192, height: 60 },
      label: 'Sub',
      uses: 'workflow:x@1',
      depth: 1
    },
    {
      id: '__start',
      kind: 'terminal',
      box: { x: -150, y: 60, width: 96, height: 32 },
      label: 'Start',
      depth: 0
    }
  ],
  edges: [
    {
      id: 'a->b',
      points: [
        { x: 276, y: 76 },
        { x: 320, y: 76 }
      ],
      label: null,
      tone: 'plain',
      back: false
    },
    {
      id: 'b->c',
      points: [
        { x: 512, y: 92 },
        { x: 536, y: 92 },
        { x: 536, y: 76 },
        { x: 560, y: 76 }
      ],
      label: 'yes',
      tone: 'yes',
      back: false
    },
    {
      id: 'c->a',
      points: [
        { x: 752, y: 76 },
        { x: 790, y: 76 },
        { x: 790, y: 20 },
        { x: 188, y: 20 },
        { x: 188, y: 50 }
      ],
      label: 'fix',
      tone: 'no',
      back: true
    }
  ]
}

describe('renderSvg: the diagram as a vector file [new]', () => {
  it('is a standalone SVG without embedded HTML', async () => {
    const svg = (await loadRenderSvg())(scene)
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(svg).not.toContain('foreignObject')
    expect(svg.trim().endsWith('</svg>')).toBe(true)
  })

  it('round-trips: one shape per node by kind, one line per edge, loops dashed', async () => {
    const svg = (await loadRenderSvg())(scene)
    const count = (re: RegExp): number => (svg.match(re) ?? []).length
    for (const kind of ['task', 'decision', 'approval', 'workflow', 'terminal', 'port', 'group']) {
      expect(count(new RegExp(`data-kind="${kind}"`, 'g')), kind).toBe(1)
    }
    expect(count(/data-edge="/g)).toBe(3)
    expect(svg).toMatch(/data-edge="c-&gt;a"[^>]*stroke-dasharray/)
  })

  it('writes labels, uses, badges and branch labels as text', async () => {
    const svg = (await loadRenderSvg())(scene)
    for (const t of [
      'Intake',
      'intake@1',
      'Ship?',
      'verify',
      'rule',
      'yes',
      'fix',
      'Start',
      'Build'
    ]) {
      expect(svg, t).toContain(`>${t}<`)
    }
  })

  it('has a view box round every box', async () => {
    const svg = (await loadRenderSvg())(scene)
    const match = svg.match(/viewBox="([^"]+)"/)
    expect(match).not.toBeNull()
    const [x, y, w, h] = (match?.[1] ?? '').split(' ').map(Number)
    for (const n of scene.nodes) {
      expect(n.box.x).toBeGreaterThanOrEqual(x)
      expect(n.box.y).toBeGreaterThanOrEqual(y)
      expect(n.box.x + n.box.width).toBeLessThanOrEqual(x + w)
      expect(n.box.y + n.box.height).toBeLessThanOrEqual(y + h)
    }
  })

  it('escapes text', async () => {
    const out = (await loadRenderSvg())({
      nodes: [
        {
          id: 'x',
          kind: 'task',
          box: { x: 0, y: 0, width: 176, height: 52 },
          label: 'a < b & "c"',
          depth: 0
        }
      ],
      edges: []
    })
    expect(out).toContain('a &lt; b &amp; &quot;c&quot;')
    expect(out).not.toContain('a < b')
  })

  it('turns Start text upright when its pill stands up', async () => {
    const render = await loadRenderSvg()
    const up = render({
      nodes: [
        {
          id: '__start',
          kind: 'terminal',
          box: { x: 0, y: 0, width: 32, height: 72 },
          label: 'START',
          depth: 0
        }
      ],
      edges: []
    })
    expect(up).toMatch(/<text[^>]*transform="rotate\(-90[^"]*"[^>]*>START</)
    expect(render(scene)).not.toContain('rotate(')
  })
})
