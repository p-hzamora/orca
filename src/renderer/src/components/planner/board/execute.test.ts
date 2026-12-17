// Execute opens the coordinator only; the worker model is named in its prompt for every dispatch.
import { describe, expect, it } from 'vitest'
import type { ExecutePorts, Run } from '../../../../../shared/planner/planner-ports'
import { withCatalogModels } from '../agents/agent-models'
import { buildCoordinatorPrompt, type InstructionStep } from './execute'
import { executeTask } from './execute-flow'

const step = (node: string): InstructionStep => ({
  kind: 'dispatch',
  node,
  commands: [
    `orca-planner orca dispatch demo ${node} 1 --run <run-id> --repo <repo> --model claude-opus-5-5 --yes`
  ]
})

function ports(steps: InstructionStep[]) {
  const argvs: string[][] = []
  const started: { prompt: string; model: string }[] = []
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fake answers by argv, so it cannot satisfy the generic Run result type.
  const run = (async (args: string[]) => {
    argvs.push(args)
    return { plan_id: 'demo', protocol: [], actions: steps, blocked: [] }
  }) as Run
  const p: ExecutePorts = {
    run,
    startCoordinator: async (prompt, _target, model) => {
      started.push({ prompt, model })
    },
    readConfig: async () => ({ repo: '/repo', model: 'claude-haiku-5-5' }),
    saveConfig: async () => {},
    askTargets: async () => null
  }
  return { p, argvs, started }
}

describe('[new] executeTask', () => {
  const models = { coordinator: 'claude-opus-5-5', worker: 'claude-haiku-5-5' }
  it('runs no dispatch itself and starts the coordinator with the worker model in its prompt', async () => {
    const { p, argvs, started } = ports([step('intake'), step('contract')])
    expect(await executeTask('demo', p, models, 'demo')).toEqual({ status: 'started' })
    expect(argvs.every((a) => a[0] === 'instructions')).toBe(true)
    expect(started).toHaveLength(1)
    expect(started[0]?.model).toBe('claude-opus-5-5')
    expect(started[0]?.prompt).toContain('--model claude-haiku-5-5')
  })
  it('cancel from the repository prompt launches nothing', async () => {
    const { p, started } = ports([step('a')])
    const noRepo: ExecutePorts = { ...p, readConfig: async () => ({}) }
    expect(await executeTask('demo', noRepo, models, 'demo')).toEqual({ status: 'cancelled' })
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
    expect(await executeTask('demo', bad, models, 'demo')).toEqual({
      status: 'failed',
      message: 'no terminal'
    })
  })
  it('names an effort in the prompt only when one is chosen', () => {
    const prompt = buildCoordinatorPrompt({
      task: 'demo',
      models: { ...models, effort: 'high' },
      steps: []
    })
    expect(prompt).toContain('--effort high')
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
