import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'

type DeleteWorkflowDialogProps = {
  id: string | null
  layer: string | undefined
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function DeleteWorkflowDialog({
  id,
  layer,
  busy,
  onConfirm,
  onCancel
}: DeleteWorkflowDialogProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open={id !== null} onOpenChange={(open) => !open && !busy && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('planner.workflows.delete.title', 'Delete workflow {{value0}}?', {
              value0: id ?? ''
            })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'planner.workflows.delete.body',
              'Every version in the {{value0}} store is deleted. This cannot be undone.',
              { value0: layer ?? 'project' }
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            {t('planner.workflows.delete.cancel', 'Cancel')}
          </Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={onConfirm}>
            {t('planner.workflows.delete.confirm', 'Delete workflow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
