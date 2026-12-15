// Kind: new (design 1). board.ts holds only BRIEF_HINT before the change.
import { describe, expect, it } from 'vitest'
import type { Plan, Task } from '../../../../../shared/planner/planner-types'
import {
  cards,
  filterByInstance,
  groupByInstance,
  inInstance,
  instanceOf,
  instances,
  localKey
} from './board'

const task = (
  id: string,
  status: Task['status'],
  blockers: string[] = [],
  requires: string[] = []
): Task => ({
  definition: {
    id,
    objective: id,
    instructions: '',
    inputs: [],
    outputs: [],
    criteria: [],
    requires,
    step: null,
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
  it('maps task and gate state to columns', () => {
    const plan: Plan = {
      ...base,
      id: 'a',
      tasks: {
        intake: task('intake', 'completed'),
        tests: task('tests', 'claimed'),
        impl: task('impl', 'failed'),
        integrate: task('integrate', 'pending', ['impl'], ['impl'])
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
    for (const c of cards(plan)) {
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
  const plan: Plan = {
    ...base,
    id: 'b',
    tasks: Object.fromEntries(keys.map((k) => [k, task(k, 'completed')])),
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
    expect(instanceOf(plan, 'first.build.specify')).toBe('first.build')
    expect(instanceOf(plan, 'first.intake')).toBe('first')
    expect(instanceOf(plan, 'final')).toBe('')
    expect(localKey('first.build.specify', 'first.build')).toBe('specify')
    expect(inInstance('first.build', 'first')).toBe(true)
    expect(inInstance('firstly', 'first')).toBe(false)

    const all = cards(plan)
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
    const row = instances(plan).find((i) => i.path === 'first')
    expect(row).toMatchObject({ depth: 0, done: 3, total: 3 })
  })
})
