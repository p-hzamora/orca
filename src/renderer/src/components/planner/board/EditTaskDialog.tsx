import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '#shared/planner/planner-types'
import type { TaskEditRefusal } from '#shared/planner/task-edit'
import { toastOk } from '../lib/toasts'
import { EditTaskBody } from './edit-task-view'
import { keepDialogOnSearchEscape } from './tickets/ticket-search-escape'
import { useEditTask } from './use-edit-task'

type EditTaskProps = {
  task: Pick<Task, 'id' | 'request' | 'plan_id' | 'ticket' | 'project'>
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
  onRefused: (refusal: TaskEditRefusal) => void
}

function EditTaskContent({
  task,
  onSaved,
  onRefused
}: Pick<EditTaskProps, 'task' | 'onSaved' | 'onRefused'>): React.JSX.Element {
  const t = useTranslate()
  const { view, draft, repo, wiring, submit } = useEditTask(task, {
    onSaved: (result) => {
      toastOk(
        result.outcome === 'unchanged'
          ? t('planner.board.editUnchanged', 'No changes')
          : t('planner.board.editSaved', 'Task updated')
      )
      onSaved()
    },
    onRefused
  })
  return (
    <DialogContent
      className="sm:max-w-xl"
      scrollable
      busy={view.phase === 'saving'}
      onEscapeKeyDown={keepDialogOnSearchEscape}
    >
      <EditTaskBody
        taskId={task.id}
        draft={draft}
        view={view}
        repo={repo}
        wiring={wiring}
        onSubmit={submit}
      />
    </DialogContent>
  )
}

/** The draft starts from the task's request each time the dialog opens (the body mounts only while open). */
export function EditTaskDialog({
  task,
  open,
  onOpenChange,
  onSaved,
  onRefused
}: EditTaskProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <EditTaskContent key={task.id} task={task} onSaved={onSaved} onRefused={onRefused} />
      ) : null}
    </Dialog>
  )
}
