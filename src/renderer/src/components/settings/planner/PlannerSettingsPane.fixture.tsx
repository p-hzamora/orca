import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PlannerInfo } from '#shared/planner/planner-channels'
import { PlannerStoreSettings } from './PlannerSettingsPane'

const noop = (): void => {}
const store = (
  storePath: string,
  storeOrigin: PlannerInfo['storeOrigin'],
  message?: string
): React.JSX.Element => (
  <PlannerStoreSettings
    info={{ storePath, storeOrigin, available: true }}
    busy={false}
    error={message ? { code: 'bridge_error', message } : undefined}
    onChange={noop}
    onReset={noop}
    onImport={noop}
  />
)

export const defaultStore = defineFixture({
  width: 640,
  render: () => store('/home/demo/.config/orca/planner', 'default')
})
export const chosenStore = defineFixture({
  width: 640,
  render: () => store('/data/shared/plans', 'setting', 'The folder is not writable.')
})
export const lockedByEnvironment = defineFixture({
  width: 640,
  render: () => store('/srv/ci/plans', 'env')
})
