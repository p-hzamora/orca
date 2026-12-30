import { Dialog } from '@/components/ui/dialog'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { DeletePreview } from '../model/delete-preview'
import { DeleteWorkflowView } from './DeleteWorkflowDialog'

const noop = (): void => {}

const view = (id: string, versions: number[], held: Partial<DeletePreview>): React.JSX.Element => (
  <Dialog open>
    <DeleteWorkflowView
      id={id}
      layer="user"
      versions={versions}
      version={versions.at(-1)}
      busy={false}
      only={false}
      onOnly={noop}
      preview={{ id, layer: 'user', versions, workflows: [], tasks: [], ...held }}
      error={undefined}
      onConfirm={noop}
      onCancel={noop}
      onOpen={noop}
    />
  </Dialog>
)

export const usedByWorkflows = defineFixture({
  width: 560,
  render: () =>
    view('review', [1, 2], {
      workflows: [
        { workflow: 'fix-bug@1', uses: 'review@1', project: null },
        { workflow: 'ship-feature@3', uses: 'review@2', project: null },
        { workflow: 'release@1', uses: 'ship-feature@3', project: null },
        { workflow: 'nightly@1', uses: 'review@2', project: '/work/beta' }
      ]
    })
})
export const usedByTasks = defineFixture({
  width: 560,
  render: () => view('review', [1], { tasks: ['api', 'ui', 'docs (/work/beta)'] })
})
