import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { StoreImportResult } from '../../../../../shared/planner/planner-channels'
import { ImportStoreDialog } from './ImportStoreDialog'

const noop = (): void => {}

const CLEAN: StoreImportResult = {
  from: '/work/alpha/.orca-planner',
  mode: 'preview',
  imported: 3,
  alreadyThere: 1,
  clashes: [],
  applied: false
}

const CLASHING: StoreImportResult = {
  ...CLEAN,
  clashes: [{ id: 'release', sourceProject: '/work/alpha', existingProject: '/work/beta' }]
}

function dialog(state: React.ComponentProps<typeof ImportStoreDialog>['state']): React.JSX.Element {
  return <ImportStoreDialog open onOpenChange={noop} state={state} onChoose={noop} onApply={noop} />
}

export const idle = defineFixture({ width: 560, render: () => dialog({ kind: 'idle' }) })
export const preview = defineFixture({
  width: 560,
  render: () => dialog({ kind: 'preview', result: CLEAN })
})
export const previewWithClashes = defineFixture({
  width: 560,
  render: () => dialog({ kind: 'preview', result: CLASHING })
})
export const done = defineFixture({
  width: 560,
  render: () => dialog({ kind: 'done', result: { ...CLEAN, mode: 'apply', applied: true } })
})
export const failed = defineFixture({
  width: 560,
  render: () =>
    dialog({ kind: 'error', error: { code: 'store_clash', message: 'Folder has no plans' } })
})
