import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PlanLink } from '#shared/planner/plan-link-mode'
import { PlanBoard } from './PlanBoard'
import type { PlanCard } from './plan-board'
import { PlanHeader } from './PlanHeader'

const card = (over: Partial<PlanCard> & Pick<PlanCard, 'id' | 'column'>): PlanCard => ({
  request: `Ship the ${over.id} part of the checkout redesign`,
  workflow: 'feature-tdd',
  done: 0,
  total: 5,
  nextStep: 'specify',
  waitsFor: [],
  needsYou: 0,
  ...over
})

const CARDS: readonly PlanCard[] = [
  card({ id: 'schema', column: 'done', done: 5 }),
  card({ id: 'api', column: 'running', done: 2, nextStep: 'build' }),
  card({ id: 'design', column: 'waiting', done: 3, needsYou: 1, nextStep: 'review' }),
  card({ id: 'ui', column: 'blocked', waitsFor: ['api', 'design'] }),
  card({ id: 'docs', column: 'blocked', waitsFor: ['ui'], workflow: null }),
  card({ id: 'telemetry', column: 'ready', nextStep: 'specify' }),
  card({ id: 'migration', column: 'failed', done: 1, nextStep: 'build' })
]

const LINKS: readonly PlanLink[] = [
  { fromTask: 'schema', toTask: 'api', outputs: ['ddl'], mode: 'after-output', metadata: {} },
  { fromTask: 'api', toTask: 'ui', outputs: ['contract'], mode: 'after-output', metadata: {} },
  { fromTask: 'design', toTask: 'ui', outputs: [], mode: 'after-task', metadata: {} },
  { fromTask: 'ui', toTask: 'docs', outputs: [], mode: 'after-task', metadata: {} },
  { fromTask: 'schema', toTask: 'migration', outputs: ['ddl'], mode: 'after-output', metadata: {} }
]

const PLAN = {
  plan_id: 'checkout-redesign',
  open: false,
  hitl: true,
  task_count: 7,
  finished_count: 1
}

const noop = (): void => {}

export const board = defineFixture({
  width: 1280,
  render: () => (
    <div className="flex h-[640px] flex-col">
      <PlanHeader running={0} plan={PLAN} cards={CARDS} onDeletePlan={noop} onPlanEdited={noop} />
      <PlanBoard
        mode="board"
        cards={CARDS}
        links={LINKS}
        onOpen={noop}
        onEdit={noop}
        onDelete={noop}
      />
    </div>
  )
})

export const graph = defineFixture({
  width: 1280,
  render: () => (
    <div className="flex h-[640px] flex-col">
      <PlanHeader running={0} plan={PLAN} cards={CARDS} onDeletePlan={noop} onPlanEdited={noop} />
      <PlanBoard
        mode="graph"
        cards={CARDS}
        links={LINKS}
        onOpen={noop}
        onEdit={noop}
        onDelete={noop}
      />
    </div>
  )
})

export const noPlan = defineFixture({
  width: 1280,
  render: () => (
    <div className="flex h-[360px] flex-col">
      <PlanHeader
        running={0}
        plan={null}
        cards={CARDS.slice(4, 6)}
        onDeletePlan={noop}
        onPlanEdited={noop}
      />
      <PlanBoard
        mode="board"
        cards={CARDS.slice(4, 6)}
        links={[]}
        onOpen={noop}
        onEdit={noop}
        onDelete={noop}
      />
    </div>
  )
})
