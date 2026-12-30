import type { TaskSummary } from '#shared/planner/planner-types'
import { DeleteTaskDialog } from './DeleteTaskDialog'
import { EditTaskDialog } from './EditTaskDialog'

export type TaskCardAction = { readonly kind: 'edit' | 'delete'; readonly taskId: string }

/** The dialog that a task card's right-click menu opened. */
export function TaskCardDialogs({
  action,
  tasks,
  onClose,
  onChanged
}: {
  action: TaskCardAction | null
  tasks: readonly TaskSummary[]
  onClose: () => void
  onChanged: () => void
}): React.JSX.Element | null {
  if (action === null) {
    return null
  }
  const closeAndRefresh = (): void => {
    onClose()
    onChanged()
  }
  if (action.kind === 'delete') {
    return (
      <DeleteTaskDialog
        taskId={action.taskId}
        open
        onOpenChange={(open) => !open && onClose()}
        onDeleted={closeAndRefresh}
      />
    )
  }
  const task = tasks.find((candidate) => candidate.id === action.taskId)
  return task ? (
    <EditTaskDialog
      task={task}
      open
      onOpenChange={(open) => !open && onClose()}
      onSaved={closeAndRefresh}
      onRefused={onChanged}
    />
  ) : null
}
