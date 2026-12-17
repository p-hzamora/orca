import { describe, expect, it } from 'vitest'
import { setLinkModeInText } from './link-mode'

// Kind: new (link-mode.ts does not exist yet). Round-trip: only one `mode` value changes.
const PLAN = `id: demo # keep
tasks:
  a: {}
  b: {}
  c: {}
links:
  - from: a
    to: b
    outputs: [spec]
    mode: after-output
    metadata: {}
  # second link
  - from: b
    to: c
    mode: after-output
    metadata: { note: x }
`

describe('setLinkModeInText [new]', () => {
  it('changes only the one mode value and restores byte-identical text', () => {
    const changed = setLinkModeInText(PLAN, 'a', 'b', 'after-task')
    expect(changed.ok).toBe(true)
    if (!changed.ok) {
      return
    }
    const expected = PLAN.replace('mode: after-output', 'mode: after-task')
    expect(changed.text).toBe(expected)

    const back = setLinkModeInText(changed.text, 'a', 'b', 'after-output')
    expect(back).toEqual({ ok: true, text: PLAN })
  })

  it('reports link_not_found for an unknown link', () => {
    expect(setLinkModeInText(PLAN, 'x', 'y', 'after-task')).toEqual({
      ok: false,
      error: 'link_not_found'
    })
  })

  it('reports invalid_file for text without links', () => {
    expect(setLinkModeInText('id: demo\n', 'a', 'b', 'after-task')).toEqual({
      ok: false,
      error: 'invalid_file'
    })
  })

  it('adds an absent mode as text, keeping aligned flow entries and block entries byte-identical elsewhere', () => {
    const text = `id: demo
tasks:
  api:      {request: r/api.md,      workflow: p@1}
  backend:  {request: r/backend.md,  workflow: c@1}
links:
  - {from: api, to: backend, outputs: [contract]}
  - from: backend
    to: api
    outputs: [x]
`
    const flow = setLinkModeInText(text, 'api', 'backend', 'after-task')
    expect(flow).toEqual({
      ok: true,
      text: text.replace('outputs: [contract]}', 'outputs: [contract], mode: after-task}')
    })
    const block = setLinkModeInText(text, 'backend', 'api', 'after-task')
    expect(block).toEqual({
      ok: true,
      text: `${text}    mode: after-task\n`
    })
  })
})
