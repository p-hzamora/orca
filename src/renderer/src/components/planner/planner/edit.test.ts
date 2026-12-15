// Kind: new (design 2). Edit = delete + create; rollback keeps data.
import { describe, expect, it } from 'vitest'
import type { PlanEvent } from '../../../../../shared/planner/planner-types'
import type { EditPorts, Run } from '../../../../../shared/planner/planner-ports'
import { editEligibility, ManualPlanError, toPlanSpec, type PlanSpec } from './edit'
import { editPlan } from './edit-flow'

const spec: PlanSpec = {
  id: 'demo',
  request: 'Build X\n',
  workflow: 'feature-tdd@2',
  params: { lang: 'ts' },
  hitl: true
}
const edited: PlanSpec = { ...spec, hitl: false, params: { lang: 'py' } }
const DELETE = ['plan', 'delete', 'demo', '--force', '--yes']
const CREATE_EDITED = [
  'plan',
  'create',
  'demo',
  '@file:request.md',
  '--workflow',
  'feature-tdd@2',
  '--param',
  'lang=py',
  '--no-hitl',
  '--yes'
]
const CREATE_ORIGINAL = [
  'plan',
  'create',
  'demo',
  '@file:request.md',
  '--workflow',
  'feature-tdd@2',
  '--param',
  'lang=ts',
  '--hitl',
  '--yes'
]

const ev = (kind: string, detail: Record<string, string> = {}): PlanEvent => ({
  at: '2026-12-14T10:00:00Z',
  kind,
  node: 'n',
  detail
})

function setup(
  answer: (args: string[], index: number) => unknown,
  loaded: PlanEvent[] = [ev('created')]
) {
  const calls: string[][] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fake answers by argv, so it cannot satisfy the generic Run result type.
  const run = (async (args: string[]) => {
    calls.push(args)
    return answer(args, calls.length - 1)
  }) as Run
  const ports: EditPorts = { run, loadEvents: async () => loaded }
  return { calls, ports }
}

describe('[new] editPlan', () => {
  it('rolls back with the original after a failed create', async () => {
    const { calls, ports } = setup((_a, i) => {
      if (i === 1) {
        throw new Error('bad param lang')
      }
      return {}
    })
    const result = await editPlan(spec, edited, ports)
    expect(calls).toEqual([DELETE, CREATE_EDITED, CREATE_ORIGINAL])
    expect(result).toEqual({ status: 'failed', message: 'bad param lang', rolledBack: true })
  })

  it('reports rolledBack false when the restore also fails', async () => {
    const { ports } = setup((_a, i) => {
      if (i >= 1) {
        throw new Error('store locked')
      }
      return {}
    })
    const result = await editPlan(spec, edited, ports)
    expect(result).toMatchObject({ status: 'failed', rolledBack: false })
  })

  it('refuses without touching the CLI once a task has started', async () => {
    const { calls, ports } = setup(() => ({}), [ev('created'), ev('claimed')])
    const result = await editPlan(spec, edited, ports)
    expect(calls).toEqual([])
    expect(result.status).toBe('failed')
  })
})

describe('[new] edit eligibility', () => {
  it('a plan without workflow has no spec', () => {
    expect(() =>
      toPlanSpec({
        id: 'm',
        request: '',
        hitl: false,
        workflow: null,
        params: {},
        next_step: '',
        tasks: {},
        sealed: true,
        ready: [],
        gates: {},
        warnings: []
      })
    ).toThrow(ManualPlanError)
  })
  it('started events refuse', () => {
    expect(editEligibility([ev('created'), ev('claimed')], { workflow: 'w@1' }).allowed).toBe(false)
  })
  it('a rule decision keeps the plan editable', () => {
    expect(
      editEligibility([ev('created'), ev('decided', { by: 'rule' })], { workflow: 'w@1' }).allowed
    ).toBe(true)
  })
})
