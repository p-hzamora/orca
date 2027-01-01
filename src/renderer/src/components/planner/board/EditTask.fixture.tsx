import type { PlannerRunReply } from '#shared/planner/planner-channels'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import { EditTaskDialog } from './EditTaskDialog'

const NEEDS_SPEC = {
  workflow: {
    id: 'build-from-spec',
    version: 2,
    status: 'tested',
    description: '',
    params: { mode: { type: 'str', default: 'fast' } },
    diagram: '',
    nodes: {},
    inputs: ['spec'],
    outputs: ['api_contract']
  },
  layer: 'user',
  versions: [1, 2],
  pinned_by: [],
  stats: { started: 0, finished: 0, passed: 0, failed_attempts: 0 }
}

const task = (id: string, outputs: string[]): unknown => ({
  id,
  workflow: 'build-from-spec@2',
  params: { mode: 'fast' },
  steps: { work: { spec: { outputs, split_from: null } } }
})

const REPLIES: Record<string, unknown> = {
  'workflow list': { workflows: [NEEDS_SPEC] },
  'plan show demo': {
    order: ['schema', 'design', 'api'],
    links: [
      { from_task: 'schema', to_task: 'api', outputs: ['spec'], mode: 'after-output', metadata: {} }
    ]
  },
  'task show api': task('api', ['api_contract']),
  'task show schema': task('schema', ['spec', 'notes']),
  'task show design': task('design', ['spec', 'mockups'])
}

const REFUSAL: PlannerRunReply = {
  ok: false,
  ms: 1,
  error: {
    code: 'invalid_plan',
    message: "1 plan error(s): api: no step takes input 'notes'",
    metadata: { errors: [] }
  }
}

const noop = (): void => {}
const answer = (replies: Record<string, unknown>) => (): void => {
  const run = async ({ argv }: { argv: string[] }): Promise<PlannerRunReply> => {
    const key = argv.join(' ')
    if (argv[1] === 'edit') {
      return REFUSAL
    }
    return key in replies
      ? { ok: true, ms: 1, value: replies[key] }
      : { ok: false, ms: 1, error: { code: 'unknown_task', message: `No reply for ${key}` } }
  }
  Reflect.set(window.api, 'planner', { ...window.api.planner, run })
}
const render = (): React.JSX.Element => (
  <EditTaskDialog
    task={{ id: 'api', plan_id: 'demo', request: 'Build the checkout API from the spec.' }}
    open
    onOpenChange={noop}
    onSaved={noop}
    onRefused={noop}
  />
)
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 300))

export const linked = defineFixture({
  width: 700,
  setup: answer(REPLIES),
  render,
  interact: settle
})
export const planUnread = defineFixture({
  width: 700,
  setup: answer(
    Object.fromEntries(Object.entries(REPLIES).filter(([key]) => key !== 'plan show demo'))
  ),
  render,
  interact: settle
})
export const refused = defineFixture({
  width: 700,
  setup: answer(REPLIES),
  render,
  interact: async () => {
    await settle()
    document.querySelector<HTMLElement>('[role="checkbox"][id$="notes"]')?.click()
    await settle()
    document.querySelector<HTMLElement>('button[type="submit"]')?.click()
    await settle()
  }
})
export const noOutput = defineFixture({
  width: 700,
  setup: answer(REPLIES),
  render,
  interact: async () => {
    await settle()
    document.querySelector<HTMLElement>('[role="checkbox"][id$="spec"]')?.click()
    await settle()
    document.querySelector<HTMLElement>('button[type="submit"]')?.click()
    await settle()
  }
})
