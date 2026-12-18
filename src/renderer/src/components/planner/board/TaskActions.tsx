import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '../../../../../shared/planner/planner-types'
import type { EditGate } from './use-edit-gate'

function hasNoPlan(task: Task): boolean {
  return (task.plan_id ?? null) === null
}

type Reason = { id: string; text: string }

type ActionState = {
  editReason: Reason | null
  deleteTaskReason: Reason | null
}

function useActionState(task: Task, gate: EditGate, ids: string): ActionState {
  const t = useTranslate()
  return {
    editReason: gate.state === 'refused' ? { id: `${ids}-edit`, text: gate.message } : null,
    deleteTaskReason: hasNoPlan(task)
      ? null
      : {
          id: `${ids}-task`,
          text: t(
            'planner.board.deleteTaskInPlanRefused',
            'orca-planner cannot delete a task that belongs to a plan. Delete the plan from its plan view.'
          )
        }
  }
}

/** Edit task and Delete task; a blocked control stays focusable and points at its reason. */
export function TaskActions({
  task,
  editGate,
  ids,
  onEdit,
  onDeleteTask
}: {
  task: Task
  editGate: EditGate
  ids: string
  onEdit: () => void
  onDeleteTask: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const { editReason, deleteTaskReason } = useActionState(task, editGate, ids)
  return (
    <div
      role="group"
      aria-label={t('planner.board.taskEditActions', 'Task edit actions')}
      className="flex items-center gap-1.5"
    >
      <Button
        type="button"
        variant="outline"
        size="toolbar"
        aria-disabled={editReason !== null || undefined}
        aria-describedby={editReason?.id}
        onClick={() => {
          if (editReason === null) {
            onEdit()
          }
        }}
      >
        <Pencil className="size-3.5" aria-hidden />
        {t('planner.board.editTask', 'Edit task')}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="toolbar"
        aria-disabled={deleteTaskReason !== null || undefined}
        aria-describedby={deleteTaskReason?.id}
        onClick={() => {
          if (deleteTaskReason === null) {
            onDeleteTask()
          }
        }}
      >
        <Trash2 className="size-3.5" aria-hidden />
        {t('planner.board.deleteTask', 'Delete task')}
      </Button>
    </div>
  )
}

/** The visible reason for every blocked control, one line each, tied to its button by id. */
export function TaskActionReasons({
  task,
  editGate,
  ids
}: {
  task: Task
  editGate: EditGate
  ids: string
}): React.JSX.Element | null {
  const { editReason, deleteTaskReason } = useActionState(task, editGate, ids)
  const reasons = [editReason, deleteTaskReason].filter(
    (reason): reason is Reason => reason !== null
  )
  if (reasons.length === 0) {
    return null
  }
  return (
    <div className="flex flex-col gap-0.5">
      {reasons.map((reason) => (
        <p key={reason.id} id={reason.id} className="text-xs text-muted-foreground">
          {reason.text}
        </p>
      ))}
    </div>
  )
}
