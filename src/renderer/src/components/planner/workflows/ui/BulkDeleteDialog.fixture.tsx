import { Dialog } from '@/components/ui/dialog'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { planBulkDelete } from '../model/bulk-delete'
import type { WorkflowUse } from '../model/delete-preview'
import { BulkDeleteView } from './BulkDeleteDialog'

const noop = (): void => {}
const preview = (id: string, workflows: WorkflowUse[], tasks: string[] = []) => ({
  id,
  layer: 'user',
  versions: [1],
  workflows,
  tasks
})

export const someAreHeld = defineFixture({
  width: 560,
  render: () => (
    <Dialog open>
      <BulkDeleteView
        chosen={4}
        found={{
          status: 'ready',
          plan: planBulkDelete([
            preview('old-review', [], ['api', 'ui']),
            preview('nightly', []),
            preview('coding-step', [
              { workflow: 'feature-tdd@2', uses: 'coding-step@1', project: null },
              { workflow: 'release@1', uses: 'feature-tdd@2', project: null }
            ]),
            preview('implement', [
              { workflow: 'coding-step@1', uses: 'implement@1', project: null },
              { workflow: 'feature-tdd@2', uses: 'coding-step@1', project: null },
              { workflow: 'release@1', uses: 'feature-tdd@2', project: null }
            ])
          ])
        }}
        done={null}
        onAdd={noop}
        onCancel={noop}
        onConfirm={noop}
      />
    </Dialog>
  )
})
