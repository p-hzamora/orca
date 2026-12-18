import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import { run, toCliError } from '../lib/planner-client'

/** Confirms `task delete`; after a refusal for unfinished work the user can force it. */
export function DeleteTaskDialog({
  taskId,
  open,
  onOpenChange,
  onDeleted
}: {
  taskId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? <DeleteTaskBody key={taskId} taskId={taskId} onDeleted={onDeleted} /> : null}
    </Dialog>
  )
}

function DeleteTaskBody({
  taskId,
  onDeleted
}: {
  taskId: string
  onDeleted: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const remove = async (): Promise<void> => {
    setBusy(true)
    try {
      await run(['task', 'delete', taskId, ...(failure ? ['--force'] : []), '--yes'])
      onDeleted()
    } catch (error) {
      setFailure(toCliError(error).message)
      setBusy(false)
    }
  }
  return (
    <DialogContent className="sm:max-w-md" busy={busy}>
      <DialogHeader>
        <DialogTitle>
          {t('planner.board.deleteTaskTitle', 'Delete task {{value0}}', { value0: taskId })}
        </DialogTitle>
        <DialogDescription>
          {t('planner.board.deleteTaskBody', 'Removes the task, its events and its evidence.')}
        </DialogDescription>
      </DialogHeader>
      {failure ? <DialogError>{failure}</DialogError> : null}
      <DialogFooter>
        <DialogCancel />
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={busy}
          onClick={() => void remove()}
        >
          {failure
            ? t('planner.board.deleteTaskForce', 'Delete anyway')
            : t('planner.board.deleteTask', 'Delete task')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
