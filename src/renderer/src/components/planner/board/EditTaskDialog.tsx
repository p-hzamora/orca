import { useState } from 'react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { Task } from '../../../../../shared/planner/planner-types'
import type { TaskEditRefusal, TaskEditResult } from '../../../../../shared/planner/task-edit'
import { useProjectChoices } from '../lib/use-project-choices'
import { projectEditState } from './edit-task-flow'
import { EditTaskBody } from './edit-task-view'
import { useEditTask } from './use-edit-task'

type EditTaskProps = {
  task: Pick<Task, 'id' | 'request' | 'plan_id'> & Partial<Pick<Task, 'steps' | 'project'>>
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (result: TaskEditResult) => void
  onRefused: (refusal: TaskEditRefusal) => void
}

function EditTaskContent({
  task,
  onSaved,
  onRefused
}: Pick<EditTaskProps, 'task' | 'onSaved' | 'onRefused'>): React.JSX.Element {
  const { view, draft, setDraft, project, setProject, submit } = useEditTask(task, {
    onSaved,
    onRefused
  })
  const { choices } = useProjectChoices()
  const [extra, setExtra] = useState<string | undefined>(undefined)
  const state = projectEditState(task)
  return (
    <DialogContent className="sm:max-w-xl" busy={view.phase === 'saving'}>
      <EditTaskBody
        taskId={task.id}
        draft={draft}
        view={view}
        onDraft={setDraft}
        onSubmit={submit}
        project={{
          value: project,
          onChange: setProject,
          choices,
          extra,
          editable: state.editable,
          reason: state.reason,
          onChooseFolder: () => {
            void window.api.planner
              .pickFolder()
              .then((picked) => {
                if (picked !== null) {
                  setExtra(picked)
                  setProject(picked)
                }
              })
              .catch(() => {})
          }
        }}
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
