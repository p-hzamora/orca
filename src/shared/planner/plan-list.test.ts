import { describe, expect, it } from 'vitest'
import { parsePlanList } from './plan-list'

// Kind: new. Fixtures are real `plan list --json` output (orca-planner 0.3.0).
describe('parsePlanList [new]', () => {
  it('keeps the CLI fields of each plan', () => {
    const result = {
      plans: [{ plan_id: 'demo', open: true, hitl: false, task_count: 2, finished_count: 0 }]
    }
    expect(parsePlanList(result)).toEqual([
      {
        plan_id: 'demo',
        open: true,
        hitl: false,
        task_count: 2,
        finished_count: 0,
        name: '',
        description: '',
        coordinator: null,
        worker: null,
        stopped: false
      }
    ])
  })

  it('returns an empty list for no plans', () => {
    expect(parsePlanList({ plans: [] })).toEqual([])
  })

  it.each([
    ['null', null],
    ['an array', []],
    ['no plans key', {}],
    ['plans not an array', { plans: 'demo' }],
    [
      'an entry without plan_id',
      { plans: [{ open: true, hitl: false, task_count: 1, finished_count: 0 }] }
    ],
    [
      'a non-number count',
      { plans: [{ plan_id: 'demo', open: true, hitl: false, task_count: '1', finished_count: 0 }] }
    ]
  ])('returns null for %s', (_name, value) => {
    expect(parsePlanList(value)).toBeNull()
  })
})
