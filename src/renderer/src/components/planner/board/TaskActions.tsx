import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { EditGate } from './use-edit-gate'

/** Edit task and Delete task; a blocked Edit stays focusable and points at its reason. */
export function TaskActions({
  editGate,
  ids,
  onEdit,
  onDeleteTask
}: {
  editGate: EditGate
  ids: string
  onEdit: () => void
  onDeleteTask: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const refused = editGate.state === 'refused'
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
        aria-disabled={refused || undefined}
        aria-describedby={refused ? `${ids}-edit` : undefined}
        onClick={() => {
          if (!refused) {
            onEdit()
          }
        }}
      >
        <Pencil className="size-3.5" aria-hidden />
        {t('planner.board.editTask', 'Edit task')}
      </Button>
      <Button type="button" variant="outline" size="toolbar" onClick={onDeleteTask}>
        <Trash2 className="size-3.5" aria-hidden />
        {t('planner.board.deleteTask', 'Delete task')}
      </Button>
    </div>
  )
}

/** Why Edit task is blocked, tied to its button by id. */
export function TaskActionReasons({
  editGate,
  ids
}: {
  editGate: EditGate
  ids: string
}): React.JSX.Element | null {
  return editGate.state === 'refused' ? (
    <p id={`${ids}-edit`} className="text-xs text-muted-foreground">
      {editGate.message}
    </p>
  ) : null
}
