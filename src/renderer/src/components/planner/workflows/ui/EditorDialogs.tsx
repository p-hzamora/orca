import type { WorkflowShow } from '#shared/planner/planner-types'
import type { NestingWorkflow } from '../../domain/step-users'
import type { useWorkflowIo } from '../model/use-workflow-io'
import { DeleteWorkflowDialog } from './DeleteWorkflowDialog'
import { SharedWorkflowDialog } from './SharedWorkflowDialog'

/** What a save or a delete of the open workflow asks first. */
export function EditorDialogs({
  io,
  shown,
  workflowId,
  nesting,
  onOpen
}: {
  io: ReturnType<typeof useWorkflowIo>
  shown: WorkflowShow | undefined
  workflowId: string
  nesting: NestingWorkflow[]
  onOpen: (id: string, version?: number) => void
}): React.JSX.Element {
  return (
    <>
      <SharedWorkflowDialog
        open={io.asking}
        workflowId={workflowId}
        nesting={nesting}
        onOpenChange={io.setAsking}
        onAll={() => void io.save({ everywhere: true })}
        onOnly={(outer) => void io.saveFor(outer)}
        onVersion={() => void io.save({ newVersion: true })}
      />
      <DeleteWorkflowDialog
        open={io.deleting !== null}
        id={io.deleting?.id ?? ''}
        layer={shown?.layer === 'user' ? 'user' : 'project'}
        versions={shown?.versions ?? []}
        version={shown?.workflow.version}
        busy={io.deleting?.busy ?? false}
        onConfirm={(choice) => void io.removeWorkflow(choice)}
        onCancel={() => io.setDeleting(null)}
        onOpen={(id, version) => {
          io.setDeleting(null)
          onOpen(id, version)
        }}
      />
    </>
  )
}
