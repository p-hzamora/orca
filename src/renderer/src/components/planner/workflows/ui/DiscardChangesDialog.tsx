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
import { answerDiscardPrompt, useDiscardPromptOpen } from '../../lib/unsaved-changes'

/** The one confirmation every planner leave shows while a step or workflow has unsaved edits. */
export function DiscardChangesDialog(): React.JSX.Element {
  const t = useTranslate()
  const open = useDiscardPromptOpen()
  return (
    <Dialog open={open} onOpenChange={(next) => !next && answerDiscardPrompt(false)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('planner.workflows.discard', 'Discard unsaved changes?')}</DialogTitle>
          <DialogDescription>
            {t(
              'planner.workflows.discardBody',
              'Your edits to this step or workflow are lost if you leave without saving.'
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => answerDiscardPrompt(false)}>
            {t('planner.workflows.discardKeep', 'Keep editing')}
          </Button>
          <Button type="button" variant="destructive" onClick={() => answerDiscardPrompt(true)}>
            {t('planner.workflows.discardConfirm', 'Discard changes')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
