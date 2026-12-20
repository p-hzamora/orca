import { describe, expect, it } from 'vitest'
import { buildPlanEditArgv, planEditState } from './edit-plan-flow'
import type { PlanCard } from './plan-board'

const plan = { plan_id: 'p-open', name: 'Old', description: 'Old text', hitl: true }

function card(id: string, column: PlanCard['column'], done = 0): PlanCard {
  return {
    id,
    column,
    request: '',
    workflow: null,
    done,
    total: 3,
    nextStep: '',
    waitsFor: [],
    needsYou: 0
  }
}

// Kind: new. Argv correctness is the silent-regression boundary: only changed fields are sent.
describe('buildPlanEditArgv [new]', () => {
  it('sends only the changed name', () => {
    const draft = { name: 'Release train', description: 'Old text', hitl: true }
    expect(buildPlanEditArgv(plan, draft)).toEqual([
      'plan',
      'edit',
      'p-open',
      '--name',
      'Release train',
      '--yes'
    ])
  })

  it('sends name and description verbatim, newlines included', () => {
    const draft = { name: 'Release train', description: 'line1\nline2', hitl: true }
    expect(buildPlanEditArgv(plan, draft)).toEqual([
      'plan',
      'edit',
      'p-open',
      '--name',
      'Release train',
      '--description',
      'line1\nline2',
      '--yes'
    ])
  })

  it('keeps an empty string for a cleared field', () => {
    const draft = { name: '', description: 'Old text', hitl: true }
    expect(buildPlanEditArgv(plan, draft)).toEqual([
      'plan',
      'edit',
      'p-open',
      '--name',
      '',
      '--yes'
    ])
  })

  it('compares a missing stored name to empty text', () => {
    const bare = { plan_id: 'p-bare', hitl: true }
    const draft = { name: '', description: '', hitl: true }
    expect(buildPlanEditArgv(bare, draft)).toBeNull()
  })

  it('emits --no-hitl only when hitl turns off', () => {
    const draft = { name: 'Old', description: 'Old text', hitl: false }
    expect(buildPlanEditArgv(plan, draft)).toEqual(['plan', 'edit', 'p-open', '--no-hitl', '--yes'])
  })

  it('emits --hitl only when hitl turns on', () => {
    const off = { ...plan, hitl: false }
    const draft = { name: 'Old', description: 'Old text', hitl: true }
    expect(buildPlanEditArgv(off, draft)).toEqual(['plan', 'edit', 'p-open', '--hitl', '--yes'])
  })

  it('returns null when nothing changed', () => {
    const draft = { name: 'Old', description: 'Old text', hitl: true }
    expect(buildPlanEditArgv(plan, draft)).toBeNull()
  })
})

describe('planEditState [new]', () => {
  it('leaves an open plan with no started task fully editable', () => {
    const state = planEditState({ open: true }, [card('a', 'ready'), card('b', 'blocked')])
    expect(state).toMatchObject({ readOnly: false, hitlLocked: false, reason: undefined })
  })

  it('leaves an open plan with no tasks fully editable', () => {
    expect(planEditState({ open: true }, [])).toMatchObject({ readOnly: false, hitlLocked: false })
  })

  it.each([['running'], ['waiting'], ['failed'], ['done']] as const)(
    'locks hitl only once a task is %s',
    (column) => {
      const state = planEditState({ open: true }, [card('a', 'ready'), card('b', column, 1)])
      expect(state.readOnly).toBe(false)
      expect(state.hitlLocked).toBe(true)
      expect(state.reason).toBeTruthy()
    }
  )

  it('makes a sealed plan read-only with a reason', () => {
    const state = planEditState({ open: false }, [card('a', 'ready')])
    expect(state.readOnly).toBe(true)
    expect(state.reason).toBeTruthy()
  })
})
