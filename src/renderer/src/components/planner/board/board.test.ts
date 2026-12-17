// Kind: new (design 1). board.ts holds only BRIEF_HINT before the change.
import { describe, expect, it } from 'vitest'
import type { Task, Step } from '../../../../../shared/planner/planner-types'
import {
  cards,
  filterByInstance,
  groupByInstance,
  inInstance,
  instanceOf,
  instances,
  localKey
} from './board'

const step = (
  id: string,
  status: Step['status'],
  blockers: string[] = [],
  requires: string[] = []
): Step => ({
  spec: {
    id,
    objective: id,
    instructions: '',
    inputs: [],
    outputs: [],
    criteria: [],
    requires,
    step_definition: null,
    writes: []
  },
  blockers,
  status,
  attempts:
    status === 'claimed'
      ? [
          {
            assignment: `${id}-1`,
            worker: 'w',
            generation: 1,
            evidence: null,
            failure: null,
            dispatch: null
          }
        ]
      : [],
  children: []
})

const base = {
  request: '',
  hitl: false,
  workflow: null,
  params: {},
  next_step: '',
  sealed: true,
  warnings: []
}

describe('[new] board columns', () => {
  it('maps step and gate state to columns', () => {
    const task: Task = {
      ...base,
      plan_id: null,
      id: 'a',
      steps: {
        intake: step('intake', 'completed'),
        tests: step('tests', 'claimed'),
        impl: step('impl', 'failed'),
        integrate: step('integrate', 'pending', ['impl'], ['impl'])
      },
      gates: {
        approve: {
          kind: 'approval',
          requires: ['intake'],
          branches: {},
          resolution: null,
          skipped: false,
          label: 'ok'
        }
      },
      ready: []
    }
    const column: Record<string, string> = {}
    for (const c of cards(task)) {
      column[c.key] = c.column
    }
    expect(column).toEqual({
      intake: 'done',
      tests: 'running',
      impl: 'failed',
      integrate: 'blocked',
      approve: 'waiting'
    })
  })
})

describe('[new] board instance paths', () => {
  const keys = [
    'first.intake',
    'first.build.specify',
    'first.build.merge',
    'second.build.approve',
    'final'
  ]
  const task: Task = {
    ...base,
    plan_id: null,
    id: 'b',
    steps: Object.fromEntries(keys.map((k) => [k, step(k, 'completed')])),
    gates: {},
    ready: [],
    instances: {
      '': 'top@1',
      first: 'one@1',
      'first.build': 'build@1',
      second: 'one@1',
      'second.build': 'build@1'
    }
  }

  it('splits keys at dots and filters on a dot boundary', () => {
    expect(instanceOf(task, 'first.build.specify')).toBe('first.build')
    expect(instanceOf(task, 'first.intake')).toBe('first')
    expect(instanceOf(task, 'final')).toBe('')
    expect(localKey('first.build.specify', 'first.build')).toBe('specify')
    expect(inInstance('first.build', 'first')).toBe(true)
    expect(inInstance('firstly', 'first')).toBe(false)

    const all = cards(task)
    const first = filterByInstance(all, 'first').map((c) => c.key)
    expect(first.sort()).toEqual(['first.build.merge', 'first.build.specify', 'first.intake'])
    expect(filterByInstance(all, '').map((c) => c.key)).toEqual(['final'])
    expect(
      groupByInstance(all)
        .map((g) => g.instance)
        .sort()
    ).toEqual(['', 'first', 'first.build', 'second.build'])
  })

  it('counts nested instances in rows', () => {
    const row = instances(task).find((i) => i.path === 'first')
    expect(row).toMatchObject({ depth: 0, done: 3, total: 3 })
  })
})
