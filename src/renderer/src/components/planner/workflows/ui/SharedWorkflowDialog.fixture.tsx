import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { SharedWorkflowDialog } from './SharedWorkflowDialog'

const noop = (): void => {}

export const twoWorkflows = defineFixture({
  width: 560,
  render: () => (
    <SharedWorkflowDialog
      open
      workflowId="review"
      nesting={[
        { name: 'fix-bug', version: 1 },
        { name: 'ship-feature', version: 1 }
      ]}
      onOpenChange={noop}
      onAll={noop}
      onOnly={noop}
      onVersion={noop}
    />
  )
})
