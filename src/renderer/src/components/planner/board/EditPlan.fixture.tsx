import { Dialog, DialogContent } from '@/components/ui/dialog'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PlanSummary } from '#shared/planner/plan-list'
import { EditPlanBody } from './edit-plan-view'
import { NewPlanForm } from './NewPlanForm'
import type { PlanCard } from './plan-board'
import { PlanHeader } from './PlanHeader'
import { planEditState } from './edit-plan-flow'

const card = (over: Partial<PlanCard> & Pick<PlanCard, 'id' | 'column'>): PlanCard => ({
  request: `Ship ${over.id}`,
  workflow: 'feature-tdd',
  done: 0,
  total: 5,
  nextStep: 'specify',
  waitsFor: [],
  needsYou: 0,
  ...over
})

const FRESH = [card({ id: 'schema', column: 'ready' })]
const STARTED = [card({ id: 'schema', column: 'running', done: 2 })]

const PLAN: PlanSummary = {
  plan_id: 'checkout-redesign',
  name: 'Checkout redesign',
  description: 'Rebuild the checkout flow: schema, API and UI, with a review before release.',
  open: true,
  hitl: true,
  task_count: 1,
  finished_count: 0,
  coordinator: { model: 'claude-opus-5-6', effort: 'high' },
  worker: { model: 'claude-sonnet-5-6', effort: null }
}

const noop = (): void => {}
const DRAFT = {
  name: PLAN.name ?? '',
  description: PLAN.description ?? '',
  hitl: true,
  coordinator: PLAN.coordinator,
  worker: PLAN.worker
}

const header = (plan: PlanSummary, cards: readonly PlanCard[]): React.JSX.Element => (
  <PlanHeader running={0} plan={plan} cards={cards} onDeletePlan={noop} onPlanEdited={noop} />
)

export const headerOpen = defineFixture({ width: 1100, render: () => header(PLAN, FRESH) })
export const headerStarted = defineFixture({ width: 1100, render: () => header(PLAN, STARTED) })
export const headerSealed = defineFixture({
  width: 1100,
  render: () => header({ ...PLAN, open: false }, FRESH)
})
export const headerUnnamed = defineFixture({
  width: 1100,
  render: () =>
    header({ plan_id: 'old-plan', open: true, hitl: false, task_count: 0, finished_count: 0 }, [])
})
export const editDialog = defineFixture({
  width: 1100,
  render: () => header(PLAN, FRESH),
  interact: async () => {
    const edit = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Edit plan')
    )
    edit?.click()
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
})

const body = (
  cards: readonly PlanCard[],
  view: React.ComponentProps<typeof EditPlanBody>['view']
): React.JSX.Element => (
  <Dialog open>
    <DialogContent className="sm:max-w-lg">
      <EditPlanBody
        planId={PLAN.plan_id}
        draft={DRAFT}
        view={view}
        state={planEditState(PLAN, cards)}
        onName={noop}
        onDescription={noop}
        onHitl={noop}
        onAgents={noop}
        onSubmit={noop}
      />
    </DialogContent>
  </Dialog>
)

export const editStartedLocked = defineFixture({
  width: 700,
  render: () => body(STARTED, { phase: 'editing' })
})
export const editRefusedStarted = defineFixture({
  width: 700,
  render: () =>
    body(FRESH, {
      phase: 'refused',
      refusal: { kind: 'started', message: 'Task schema has started: human in the loop is fixed.' }
    })
})
export const editRefusedSealed = defineFixture({
  width: 700,
  render: () =>
    body(FRESH, {
      phase: 'refused',
      refusal: { kind: 'sealed', message: 'Plan checkout-redesign was compiled from a plan file.' }
    })
})
export const editRefusedGate = defineFixture({
  width: 700,
  render: () =>
    body(FRESH, {
      phase: 'refused',
      refusal: {
        kind: 'gate',
        message: 'Decisions need a person.',
        decisions: ['schema.review', 'api.release']
      }
    })
})
export const newPlan = defineFixture({
  width: 700,
  render: () => <NewPlanForm open taken={[]} onOpenChange={noop} onCreated={noop} />
})
