import { defineFixture } from '../../../component-fixtures/component-fixture'
import { StoreBar } from './StoreBar'

const noop = async (): Promise<void> => {}

export const defaultStore = defineFixture({
  width: 640,
  render: () => (
    <StoreBar
      storePath="/home/demo/.config/orca/planner"
      storeOrigin="default"
      busy={false}
      onChange={noop}
      onReset={noop}
      onImport={() => {}}
      error={undefined}
    />
  )
})

export const chosenStore = defineFixture({
  width: 640,
  render: () => (
    <StoreBar
      storePath="/data/shared/plans"
      storeOrigin="setting"
      busy={false}
      onChange={noop}
      onReset={noop}
      onImport={() => {}}
      error={undefined}
    />
  )
})

export const lockedByEnvironment = defineFixture({
  width: 640,
  render: () => (
    <StoreBar
      storePath="/srv/ci/plans"
      storeOrigin="env"
      busy={false}
      onChange={noop}
      onReset={noop}
      onImport={() => {}}
      error={undefined}
    />
  )
})

export const failedChange = defineFixture({
  width: 640,
  render: () => (
    <StoreBar
      storePath="/data/shared/plans"
      storeOrigin="setting"
      busy={false}
      onChange={noop}
      onReset={noop}
      onImport={() => {}}
      error={{ code: 'bridge_error', message: 'Error: folder is not writable' }}
    />
  )
})
