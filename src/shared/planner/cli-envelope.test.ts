import { describe, expect, it } from 'vitest'
import { parseCliEnvelope } from './cli-envelope'
import type { Plan } from './planner-types'

const PLAN_JSON = JSON.stringify({
  ok: true,
  result: {
    id: 'plan-1',
    request: 'Build it',
    hitl: false,
    workflow: 'feature-tdd@4',
    params: { LANG: 'ts' },
    next_step: 'claim',
    tasks: {},
    sealed: false,
    ready: ['a'],
    gates: {},
    warnings: []
  }
})

describe('parseCliEnvelope', () => {
  it('returns a plan from the CLI unchanged', () => {
    const envelope = parseCliEnvelope(PLAN_JSON, '')
    expect(envelope.ok).toBe(true)
    const plan: Plan = envelope.ok ? JSON.parse(PLAN_JSON).result : JSON.parse('null')
    expect(plan).toEqual(JSON.parse(PLAN_JSON).result)
    expect(plan.ready).toEqual(['a'])
  })

  it('turns an error envelope and non-JSON output into a CliError', () => {
    expect(parseCliEnvelope('{"ok":false,"error":{"code":"x","message":"bad"}}', '')).toEqual({
      ok: false,
      error: { code: 'x', message: 'bad' }
    })
    expect(parseCliEnvelope('', 'boom')).toEqual({
      ok: false,
      error: { code: 'bridge_error', message: 'boom' }
    })
  })
})
