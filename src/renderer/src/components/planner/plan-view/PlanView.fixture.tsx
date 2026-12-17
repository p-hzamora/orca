import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PlanLink } from '../../../../../shared/planner/plan-link-mode'
import { PlanLinksTable } from './PlanLinksTable'
import { PlanTaskList } from './PlanTaskList'

const LINKS: readonly PlanLink[] = [
  { fromTask: 'api', toTask: 'ui', outputs: ['contract'], mode: 'after-output', metadata: {} },
  { fromTask: 'ui', toTask: 'docs', outputs: ['screens', 'copy'], mode: 'after-task', metadata: {} }
]

const noop = (): void => {}

export const ready = defineFixture({
  width: 560,
  render: () => (
    <div className="flex flex-col gap-4">
      <PlanTaskList
        tasks={[
          { id: 'api', steps: [{ id: 'build', status: 'completed' }] },
          { id: 'ui', steps: [{ id: 'build', status: 'claimed' }] }
        ]}
      />
      <PlanLinksTable
        links={LINKS}
        editable
        pending={false}
        error={null}
        saved={null}
        sealedReason={null}
        onModeChange={noop}
      />
    </div>
  )
})

export const sealed = defineFixture({
  width: 560,
  render: () => (
    <PlanLinksTable
      links={LINKS}
      editable={false}
      pending={false}
      error={null}
      saved={null}
      sealedReason="Plan is sealed"
      onModeChange={noop}
    />
  )
})
