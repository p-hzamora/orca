// Execute opens the coordinator only; the agents travel in the plan, never in the prompt.
import { describe, expect, it } from 'vitest'
import type { ExecutePorts, Run } from '#shared/planner/planner-ports'
import { withCatalogModels } from '../agents/agent-models'
import type { InstructionStep } from './execute'
import { executePlan } from './execute-flow'
import { agentsOf } from './plan-agents'

const step = (node: string): InstructionStep => ({
  kind: 'dispatch',
  node,
  commands: [
    `orca-planner orca dispatch demo ${node} 1 --run <run-id> --repo <repo> --model claude-opus-5-5 --yes`
  ]
})

function ports(steps: InstructionStep[]) {
  const argvs: string[][] = []
  const started: { prompt: string; model: string; effort: string | undefined }[] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fake answers by argv, so it cannot satisfy the generic Run result type.
  const run = (async (args: string[]) => {
    argvs.push(args)
    return { plan_id: 'demo', protocol: [], actions: steps, blocked: [] }
  }) as Run
  const p: ExecutePorts = {
    run,
    closeCoordinators: async () => 'not-running',
    startCoordinator: async (prompt, _target, model, effort) => {
      started.push({ prompt, model, effort })
    },
    readConfig: async () => ({ repo: '/repo', model: 'claude-haiku-5-5' }),
    saveConfig: async () => {},
    askTargets: async () => null,
    boundWorkspace: async () => null
  }
  return { p, argvs, started }
}

describe('[new] executePlan', () => {
  const models = { coordinator: 'claude-opus-5-5', worker: 'claude-haiku-5-5' }
  const saved = agentsOf(models)
  it('starts the coordinator without a model in its prompt, so a step keeps its own agent', async () => {
    const { p, argvs, started } = ports([step('intake'), step('contract')])
    expect(await executePlan('demo', p, models, saved, ['/project'])).toEqual({ status: 'started' })
    expect(argvs.every((a) => a[0] === 'instructions')).toBe(true)
    expect(started).toHaveLength(1)
    expect(started[0]?.model).toBe('claude-opus-5-5')
    expect(started[0]?.prompt).not.toContain('claude-haiku-5-5')
  })
  it('saves changed agents to the plan before the coordinator starts', async () => {
    const { p, argvs, started } = ports([step('a')])
    const chosen = { ...models, coordinatorEffort: 'high', worker: 'gpt-6-luna', effort: 'low' }
    expect(await executePlan('demo', p, chosen, saved, ['/project'])).toEqual({ status: 'started' })
    expect(argvs.at(-1)).toEqual([
      'plan',
      'edit',
      'demo',
      '--coordinator-effort',
      'high',
      '--worker-model',
      'gpt-6-luna',
      '--worker-effort',
      'low',
      '--yes'
    ])
    expect(started[0]?.effort).toBe('high')
  })
  it('cancel from the repository prompt launches nothing', async () => {
    const { p, started } = ports([step('a')])
    const noRepo: ExecutePorts = { ...p, readConfig: async () => ({}) }
    expect(await executePlan('demo', noRepo, models, saved, ['/project'])).toEqual({
      status: 'cancelled'
    })
    expect(started).toEqual([])
  })
  it('coordinator launch failure is returned, not thrown', async () => {
    const { p } = ports([step('a')])
    const bad: ExecutePorts = {
      ...p,
      startCoordinator: async () => {
        throw new Error('no terminal')
      }
    }
    expect(await executePlan('demo', bad, models, saved, ['/project'])).toEqual({
      status: 'failed',
      message: 'no terminal'
    })
  })
})

describe('[new] withCatalogModels', () => {
  const catalog = { agents: [{ id: 'codex', models: [{ id: 'gpt-a', label: 'A', efforts: [] }] }] }
  it('swaps a model the catalog lacks for its first model, keeps a listed one', () => {
    expect(withCatalogModels({ coordinator: 'claude-opus-5-5', worker: 'gpt-a' }, catalog)).toEqual(
      { coordinator: 'gpt-a', worker: 'gpt-a' }
    )
  })
  it('keeps the choice when the catalog is empty', () => {
    const chosen = { coordinator: 'claude-opus-5-5', worker: 'claude-sonnet-5-5' }
    expect(withCatalogModels(chosen, { agents: [] })).toEqual(chosen)
  })
})
