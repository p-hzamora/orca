import { describe, expect, it } from 'vitest'
import { classifyTaskEditRefusal, parseTaskEditResult } from './task-edit'
import type { CliError } from './planner-types'

// Kind: new. Result fixtures are real `task edit --yes --json` output (orca-planner 0.3.0).
describe('parseTaskEditResult [new]', () => {
  it('reads an edited task', () => {
    const value = { id: 't-abc', plan_id: 'demo', outcome: 'edited', workflow: null }
    expect(parseTaskEditResult(value)).toEqual({
      id: 't-abc',
      planId: 'demo',
      outcome: 'edited',
      workflow: null
    })
  })

  it('treats an unchanged edit as a result, not an error', () => {
    const value = { id: 't-abc', plan_id: 'demo', outcome: 'unchanged', workflow: 'feature-tdd' }
    expect(parseTaskEditResult(value)).toEqual({
      id: 't-abc',
      planId: 'demo',
      outcome: 'unchanged',
      workflow: 'feature-tdd'
    })
  })

  it('keeps an orphan task plan as null', () => {
    const value = { id: 't-abc', plan_id: null, outcome: 'edited', workflow: null }
    expect(parseTaskEditResult(value)?.planId).toBeNull()
  })

  it.each([
    ['null', null],
    ['an unknown outcome', { id: 't-abc', plan_id: 'demo', outcome: 'deleted', workflow: null }],
    ['no id', { plan_id: 'demo', outcome: 'edited', workflow: null }]
  ])('returns null for %s', (_name, value) => {
    expect(parseTaskEditResult(value)).toBeNull()
  })
})

describe('classifyTaskEditRefusal [new]', () => {
  it('returns the task_started message verbatim', () => {
    const error: CliError = { code: 'task_started', message: 'Task t-abc already has work.' }
    expect(classifyTaskEditRefusal(error)).toEqual({
      kind: 'started',
      message: 'Task t-abc already has work.'
    })
  })

  it('returns the plan_sealed message verbatim', () => {
    const error: CliError = { code: 'plan_sealed', message: 'Plan demo is compiled.' }
    expect(classifyTaskEditRefusal(error)).toEqual({
      kind: 'sealed',
      message: 'Plan demo is compiled.'
    })
  })

  it('lists the invalid_plan errors', () => {
    const error: CliError = {
      code: 'invalid_plan',
      message: 'The edit is invalid.',
      metadata: { errors: ['e1', 'e2'] }
    }
    expect(classifyTaskEditRefusal(error)).toEqual({
      kind: 'invalid',
      message: 'The edit is invalid.',
      errors: ['e1', 'e2']
    })
  })

  it('falls back to other for any other code', () => {
    expect(classifyTaskEditRefusal({ code: 'unknown_task', message: 'none' })).toEqual({
      kind: 'other',
      code: 'unknown_task',
      message: 'none'
    })
  })
})
