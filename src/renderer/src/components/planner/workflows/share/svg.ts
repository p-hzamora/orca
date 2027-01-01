/**
 * The diagram as a standalone vector file: real SVG shapes, lines and text (no embedded HTML), in
 * a light palette for paper, drawn from a Scene. The same file is the PNG (rasterised) and the PDF
 * (printed), so all three look alike. Pure.
 */
import type { Box } from '../model/layout'
import type { Point } from '../model/model'
import { roundedPath } from '../model/route'
import { midpoint, pointBack } from '../model/route-edit'
import { type Scene, sceneBounds, type SceneEdge, type SceneNode } from './scene'

const INK = '#171717'
const MUTED = '#525252'
const LINE = '#737373'
const BORDER = '#d4d4d4'
const SANS = "Geist, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
const MONO = "'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"
const TONE: Record<SceneEdge['tone'], string> = { yes: '#16a34a', no: '#dc2626', plain: LINE }
const KIND = {
  task: { fill: '#ffffff', stroke: BORDER },
  workflow: { fill: '#ffffff', stroke: '#a3a3a3' },
  decision: { fill: '#f3efff', stroke: '#8b5cf6' },
  approval: { fill: '#fff3eb', stroke: '#f97316' }
}
const TONES = ['yes', 'no', 'plain'] as const
const BADGE: Record<string, string> = {
  verify: '#16a34a',
  review: '#2563eb',
  research: '#ca8a04',
  rule: '#7c3aed',
  agent: '#7c3aed',
  person: '#7c3aed'
}

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const n = (v: number) => +v.toFixed(2)
/** Cut text to what fits a width, at an average glyph width. */
const fit = (text: string, width: number, glyph: number) => {
  const max = Math.max(1, Math.floor(width / glyph))
  return text.length <= max ? text : `${text.slice(0, Math.max(1, max - 1))}…`
}
const text = (
  x: number,
  y: number,
  s: string,
  o: {
    size: number
    weight?: number
    fill?: string
    mono?: boolean
    anchor?: string
    spacing?: number
    upright?: boolean
  }
) =>
  `<text x="${n(x)}" y="${n(y)}"${o.upright ? ` transform="rotate(-90 ${n(x)} ${n(y)})"` : ''} font-family="${esc(o.mono ? MONO : SANS)}" font-size="${o.size}"${o.weight ? ` font-weight="${o.weight}"` : ''} fill="${o.fill ?? INK}" text-anchor="${o.anchor ?? 'middle'}" dominant-baseline="central"${o.spacing ? ` letter-spacing="${o.spacing}"` : ''}>${esc(s)}</text>`

/** Label, uses and chips, centred in a node; `inset` keeps them clear of slanted sides. */
function body(node: SceneNode, inset: number): string {
  const { x, y, width, height } = node.box
  const cx = x + width / 2
  const room = width - 2 * inset
  const badges = node.badges ?? []
  const rows = 1 + (node.uses ? 1 : 0) + (badges.length ? 1 : 0)
  const lineH = [17, 14, 20]
  const total = lineH.slice(0, rows).reduce((t, h) => t + h, 0)
  let at = y + height / 2 - total / 2
  const out: string[] = []
  out.push(text(cx, at + 8.5, fit(node.label, room, 7.4), { size: 13, weight: 600 }))
  at += 17
  if (node.uses) {
    out.push(text(cx, at + 7, fit(node.uses, room, 6.4), { size: 10.5, fill: MUTED, mono: true }))
    at += 14
  }
  if (badges.length) {
    const widths = badges.map((b) => b.length * 6 + 14)
    let bx = cx - (widths.reduce((t, w) => t + w, 0) + 4 * (badges.length - 1)) / 2
    for (const [i, b] of badges.entries()) {
      const color = BADGE[b] ?? MUTED
      out.push(
        `<rect x="${n(bx)}" y="${n(at + 2)}" width="${widths[i]}" height="16" rx="3" fill="${color}" fill-opacity="0.1" stroke="${color}" stroke-opacity="0.35"/>`
      )
      out.push(text(bx + widths[i] / 2, at + 10, b, { size: 10, weight: 500, fill: color }))
      bx += widths[i] + 4
    }
  }
  return out.join('')
}

function shape(node: SceneNode): string {
  const { x, y, width: w, height: h } = node.box
  const open = `<g data-id="${esc(node.id)}" data-kind="${node.kind}">`
  const poly = (pts: [number, number][], c: { fill: string; stroke: string }) =>
    `<polygon points="${pts.map(([px, py]) => `${n(x + (px / 100) * w)},${n(y + (py / 100) * h)}`).join(' ')}" fill="${c.fill}" stroke="${c.stroke}" stroke-width="1.25" stroke-linejoin="round"/>`
  switch (node.kind) {
    case 'group': {
      const tint = node.depth > 0 ? '#f5f5f5' : '#fafafa'
      return (
        `${open}<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="6" fill="${tint}" stroke="#a3a3a3" stroke-dasharray="5 4"/>` +
        `<line x1="${n(x)}" y1="${n(y + 40)}" x2="${n(x + w)}" y2="${n(y + 40)}" stroke="#a3a3a3" stroke-opacity="0.6" stroke-dasharray="5 4"/>` +
        `<rect x="${n(x + 12)}" y="${n(y + 14)}" width="12" height="12" rx="1.5" fill="none" stroke="${MUTED}"/><line x1="${n(x + 16)}" y1="${n(y + 14)}" x2="${n(x + 16)}" y2="${n(y + 26)}" stroke="${MUTED}"/><line x1="${n(x + 20)}" y1="${n(y + 14)}" x2="${n(x + 20)}" y2="${n(y + 26)}" stroke="${MUTED}"/>${text(
          x + 34,
          y + 20,
          fit(node.label, w / 2, 7.4),
          {
            size: 13,
            weight: 600,
            anchor: 'start'
          }
        )}${
          node.uses
            ? text(
                x + 34 + Math.min(node.label.length, w / 2 / 7.4) * 7.4 + 10,
                y + 20,
                fit(node.uses, w / 2 - 50, 6.4),
                { size: 10.5, fill: MUTED, mono: true, anchor: 'start' }
              )
            : ''
        }</g>`
      )
    }
    case 'port':
    case 'terminal':
      return `${open}<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(h / 2)}" fill="#f2f2f2" stroke="#a3a3a3"/>${text(
        x + w / 2,
        y + h / 2,
        node.label,
        {
          size: node.kind === 'port' ? 9.5 : 11,
          weight: 600,
          fill: MUTED,
          spacing: 0.6,
          upright: h > w
        }
      )}</g>`
    case 'decision':
      return `${open}${poly(
        [
          [50, 0.5],
          [99.5, 50],
          [50, 99.5],
          [0.5, 50]
        ],
        KIND.decision
      )}${body(node, w * 0.2)}</g>`
    case 'approval':
      return `${open}${poly(
        [
          [0.5, 0.5],
          [99.5, 0.5],
          [91, 99.5],
          [9, 99.5]
        ],
        KIND.approval
      )}${body(node, w * 0.12)}</g>`
    case 'workflow':
      return (
        `${open}<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="2" fill="${KIND.workflow.fill}" stroke="${KIND.workflow.stroke}"/>` +
        `<line x1="${n(x + 10)}" y1="${n(y)}" x2="${n(x + 10)}" y2="${n(y + h)}" stroke="${KIND.workflow.stroke}"/><line x1="${n(x + w - 10)}" y1="${n(y)}" x2="${n(x + w - 10)}" y2="${n(y + h)}" stroke="${KIND.workflow.stroke}"/>` +
        `${body(node, 24)}</g>`
      )
    case 'task':
      return `${open}<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="6" fill="${KIND.task.fill}" stroke="${KIND.task.stroke}"/>${body(node, 14)}</g>`
  }
}

/** Where the canvas puts an edge's label: just before the target for a branch, else midway. */
function labelAt(e: SceneEdge): Point {
  if (!e.label || e.back) {
    return midpoint(e.points)
  }
  const [a, b] = e.points.slice(-2)
  return pointBack(e.points, a && b && a.y === b.y ? 44 : 24)
}

function edge(e: SceneEdge): string {
  if (e.points.length < 2) {
    return ''
  }
  const color = TONE[e.tone]
  const path = `<path data-edge="${esc(e.id)}" d="${roundedPath(e.points, 10)}" fill="none" stroke="${color}" stroke-width="1.5"${e.back ? ' stroke-dasharray="6 4"' : ''} marker-end="url(#arrow-${e.tone})"/>`
  if (!e.label) {
    return path
  }
  const p = labelAt(e)
  const w = e.label.length * 6.4 + 16
  return `${
    path
  }<g data-label="${esc(e.id)}"><rect x="${n(p.x - w / 2)}" y="${n(p.y - 9)}" width="${n(w)}" height="18" rx="9" fill="#ffffff" stroke="${color}" stroke-opacity="0.45"/>${text(
    p.x,
    p.y,
    e.label,
    {
      size: 10.5,
      weight: 500,
      fill: e.tone === 'plain' ? '#7c3aed' : color,
      mono: true
    }
  )}</g>`
}

/** The whole picture: frames (outermost first), then lines, then nodes, then branch labels. */
export function renderSvg(scene: Scene, opts: { padding?: number } = {}): string {
  const pad = opts.padding ?? 24
  const b: Box = sceneBounds(scene)
  const view = { x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + 2 * pad }
  const frames = scene.nodes.filter((x) => x.kind === 'group').sort((a, c) => a.depth - c.depth)
  const rest = scene.nodes.filter((x) => x.kind !== 'group')
  const markers = TONES.map(
    (t) =>
      `<marker id="arrow-${t}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${TONE[t]}"/></marker>`
  ).join('')
  const lines = scene.edges.map((e) => edge({ ...e, label: null })).join('')
  const labels = scene.edges
    .filter((e) => e.label)
    .map((e) => edge(e).replace(/^<path[^>]*\/>/, ''))
    .join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(view.x)} ${n(view.y)} ${n(view.width)} ${n(view.height)}" width="${n(view.width)}" height="${n(view.height)}">` +
    `<defs>${markers}</defs>` +
    `<rect x="${n(view.x)}" y="${n(view.y)}" width="${n(view.width)}" height="${n(view.height)}" fill="#ffffff"/>${frames
      .map(shape)
      .join('')}${lines}${rest.map(shape).join('')}${labels}</svg>`
  )
}
