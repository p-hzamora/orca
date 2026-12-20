import { describe, expect, it } from 'vitest'
import { classifyPlanEditRefusal, parsePlanEditResult } from './plan-edit'
import type { CliError } from './planner-types'

// Kind: new. Outcome vocabulary follows the engine code and tests: saved | unchanged.
describe('parsePlanEditResult [new]', () => {
  it('reads a saved edit', () => {
    const value = {
      id: 'demo',
      name: 'Release train',
      description: 'line1\nline2',
      hitl: false,
      outcome: 'saved'
    }
    expect(parsePlanEditResult(value)).toEqual({
      id: 'demo',
      name: 'Release train',
      description: 'line1\nline2',
      hitl: false,
      outcome: 'saved'
    })
  })

  it('treats an unchanged edit as a result, not an error', () => {
    const value = { id: 'demo', name: '', description: '', hitl: true, outcome: 'unchanged' }
    expect(parsePlanEditResult(value)).toEqual({
      id: 'demo',
      name: '',
      description: '',
      hitl: true,
      outcome: 'unchanged'
    })
  })

  it('defaults a missing name and description to empty text', () => {
    const value = { id: 'demo', hitl: true, outcome: 'saved' }
    expect(parsePlanEditResult(value)).toEqual({
      id: 'demo',
      name: '',
      description: '',
      hitl: true,
      outcome: 'saved'
    })
  })

  it.each([
    ['null', null],
    ['a string', 'saved'],
    [
      'an unknown outcome',
      { id: 'demo', name: '', description: '', hitl: true, outcome: 'deleted' }
    ],
    ['no id', { name: '', description: '', hitl: true, outcome: 'saved' }],
    ['a non-boolean hitl', { id: 'demo', name: '', description: '', hitl: 'yes', outcome: 'saved' }]
  ])('returns null for %s', (_name, value) => {
    expect(parsePlanEditResult(value)).toBeNull()
  })
})

describe('classifyPlanEditRefusal [new]', () => {
  it('returns the plan_sealed message verbatim', () => {
    const error: CliError = { code: 'plan_sealed', message: 'Plan demo is compiled.' }
    expect(classifyPlanEditRefusal(error)).toEqual({
      kind: 'sealed',
      message: 'Plan demo is compiled.'
    })
  })

  it('returns the task_started message verbatim', () => {
    const error: CliError = { code: 'task_started', message: 'Task t-abc already has work.' }
    expect(classifyPlanEditRefusal(error)).toEqual({
      kind: 'started',
      message: 'Task t-abc already has work.'
    })
  })

  it('lists the decisions a workflow_gate refusal names', () => {
    const error: CliError = {
      code: 'workflow_gate',
      message: 'Decisions need a person.',
      metadata: { decisions: ['t1:review', 't2:approve'] }
    }
    expect(classifyPlanEditRefusal(error)).toEqual({
      kind: 'gate',
      message: 'Decisions need a person.',
      decisions: ['t1:review', 't2:approve']
    })
  })

  it('gives a workflow_gate refusal without usable decisions an empty list', () => {
    const error: CliError = {
      code: 'workflow_gate',
      message: 'Decisions need a person.',
      metadata: { decisions: 'nope' }
    }
    expect(classifyPlanEditRefusal(error)).toEqual({
      kind: 'gate',
      message: 'Decisions need a person.',
      decisions: []
    })
  })

  it('keeps the code and message of any other error', () => {
    const error: CliError = { code: 'unknown_command', message: 'No such command: plan edit.' }
    expect(classifyPlanEditRefusal(error)).toEqual({
      kind: 'other',
      code: 'unknown_command',
      message: 'No such command: plan edit.'
    })
  })
})
