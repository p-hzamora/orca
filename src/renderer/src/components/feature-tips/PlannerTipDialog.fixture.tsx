import { FEATURE_TIPS } from '../../../../shared/feature-education/feature-tips'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { PlannerTipDialog } from './PlannerTipDialog'

const tip = FEATURE_TIPS.find((item) => item.id === 'orca-planner')
if (!tip) {
  throw new Error('orca-planner feature tip is missing')
}

export const open = defineFixture({
  render: () => (
    <PlannerTipDialog
      open
      tip={tip}
      primaryBusy={false}
      onOpenChange={() => {}}
      onPrimaryAction={() => {}}
      onSkip={() => {}}
    />
  )
})
