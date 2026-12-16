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

type DiscardChangesDialogProps = {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function DiscardChangesDialog({
  open,
  onConfirm,
  onCancel
}: DiscardChangesDialogProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('planner.workflows.discard', 'Discard unsaved changes?')}</DialogTitle>
          <DialogDescription>
            {t(
              'planner.workflows.discardBody',
              'The edits to this workflow are lost if you leave it now.'
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('planner.workflows.discardKeep', 'Keep editing')}
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm}>
            {t('planner.workflows.discardConfirm', 'Discard changes')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
