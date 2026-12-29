import { defineFixture } from '../../../component-fixtures/component-fixture'
import { SharedStepDialog } from './SharedStepDialog'

const noop = (): void => {}
const shared = {
  open: true,
  stepId: 'run-tests',
  workflows: ['fix-bug', 'release', 'ship-feature'],
  onOpenChange: noop,
  onAll: noop,
  onOnlyThis: noop,
  onVersion: noop
}

export const fromWorkflow = defineFixture({
  width: 560,
  render: () => <SharedStepDialog {...shared} within="fix-bug" />
})

export const fromLibrary = defineFixture({
  width: 560,
  render: () => <SharedStepDialog {...shared} />
})
