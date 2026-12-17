import { describe, expect, it } from 'vitest'
import { parsePlannerStdout } from './planner-cli'

// Kind: new (module does not exist yet). Round-trip: CLI stdout -> envelope value unchanged.
const TASK_ENVELOPE = JSON.stringify({
  ok: true,
  result: {
    schema_version: 3,
    id: 'gui-foundation',
    steps: [
      {
        id: 'intake',
        status: 'done',
        gates: [{ id: 'g1', kind: 'approval', deciders: [{ type: 'human' }] }]
      },
      { id: 'code.tests', status: 'ready', requires: ['intake'], gates: [] }
    ]
  }
})

describe('parsePlannerStdout [new]', () => {
  it('returns the CLI envelope result unchanged', () => {
    const parsed = parsePlannerStdout(TASK_ENVELOPE)
    expect(parsed).toEqual(JSON.parse(TASK_ENVELOPE))
  })

  it.each([['not json {'], ['']])('reports bad_output for %j', (stdout) => {
    const parsed = parsePlannerStdout(stdout)
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) {
      expect(parsed.error.code).toBe('bad_output')
    }
  })
})
