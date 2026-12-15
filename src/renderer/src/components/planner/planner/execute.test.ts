// Kind: new (design 2). Worker model fills `--model`; one failure never stops the rest.
import { describe, expect, it } from 'vitest'
import type { ExecutePorts, OrcaTarget, Run } from '../../../../../shared/planner/planner-ports'
import { buildDispatchArgs, type InstructionStep } from './execute'
import { executePlan } from './execute-flow'

const step = (node: string, extra = ''): InstructionStep => ({
  kind: 'dispatch',
  node,
  commands: [
    `orca-planner orca dispatch demo ${node} 1 --run <run-id> --repo <repo> --model claude-opus-5-5 ${extra}--yes`
  ]
})
const target: OrcaTarget = { run: 'run_1', repo: '/repo', model: 'claude-haiku-5-5' }

describe('[new] buildDispatchArgs', () => {
  it('replaces the model and keeps the effort', () => {
    expect(buildDispatchArgs(step('contract', '--effort high '), target)).toEqual([
      'orca',
      'dispatch',
      'demo',
      'contract',
      '1',
      '--run',
      'run_1',
      '--repo',
      '/repo',
      '--model',
      'claude-haiku-5-5',
      '--effort',
      'high',
      '--yes'
    ])
  })
  it('handles --model=X form', () => {
    const s: InstructionStep = {
      kind: 'dispatch',
      node: 'a',
      commands: ['orca-planner orca dispatch demo a 1 --model=x --yes']
    }
    expect(buildDispatchArgs(s, target)).toContain('claude-haiku-5-5')
    expect(buildDispatchArgs(s, target).join(' ')).not.toContain('=x')
  })
})

function ports(steps: InstructionStep[], failNode?: string) {
  const dispatched: string[][] = []
  const events: string[] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fake answers by argv, so it cannot satisfy the generic Run result type.
  const run = (async (args: string[]) => {
    if (args[0] === 'instructions') {
      return { plan_id: 'demo', protocol: [], steps, blocked: [] }
    }
    if (args[0] === 'orca') {
      events.push(`dispatch:${args[3]}`)
      dispatched.push(args)
      if (args[3] === failNode) {
        throw new Error('boom')
      }
    }
    return {}
  }) as Run
  const p: ExecutePorts = {
    run,
    startCoordinator: async () => {
      events.push('coordinator')
    },
    readConfig: async () => ({ repo: '/repo', model: 'claude-haiku-5-5' }),
    saveConfig: async () => {},
    askTargets: async () => null
  }
  return { p, dispatched, events }
}

describe('[new] executePlan', () => {
  const models = { coordinator: 'claude-opus-5-5', worker: 'claude-haiku-5-5' }
  it('dispatches every ready step with the worker model, then starts the coordinator', async () => {
    const { p, dispatched, events } = ports([step('intake'), step('contract')])
    expect(await executePlan('demo', p, models)).toEqual({ status: 'started' })
    expect(dispatched.every((a) => a.includes('claude-haiku-5-5'))).toBe(true)
    expect(events).toEqual(['dispatch:intake', 'dispatch:contract', 'coordinator'])
  })
  it('one failed dispatch does not stop the others', async () => {
    const { p, events } = ports([step('a'), step('b'), step('c')], 'b')
    await executePlan('demo', p, models)
    expect(events.filter((e) => e.startsWith('dispatch'))).toEqual([
      'dispatch:a',
      'dispatch:b',
      'dispatch:c'
    ])
  })
  it('cancel from the repository prompt launches nothing', async () => {
    const { p, events } = ports([step('a')])
    const noRepo: ExecutePorts = { ...p, readConfig: async () => ({}) }
    expect(await executePlan('demo', noRepo, models)).toEqual({ status: 'cancelled' })
    expect(events).toEqual([])
  })
  it('coordinator launch failure is returned, not thrown', async () => {
    const { p } = ports([step('a')])
    const bad: ExecutePorts = {
      ...p,
      startCoordinator: async () => {
        throw new Error('no terminal')
      }
    }
    expect(await executePlan('demo', bad, models)).toEqual({
      status: 'failed',
      message: 'no terminal'
    })
  })
})
