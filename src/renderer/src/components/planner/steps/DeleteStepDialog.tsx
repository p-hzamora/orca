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
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry } from '../../../../../shared/planner/planner-types'
import { perform } from '../lib/actions'

type DeleteStepDialogProps = {
  entry: StepDefinitionEntry | null
  onOpenChange: (open: boolean) => void
  onDone: (id: string) => void
}

export function DeleteStepDialog({
  entry,
  onOpenChange,
  onDone
}: DeleteStepDialogProps): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const id = entry?.step.id ?? ''

  const confirm = async (): Promise<void> => {
    if (!entry) {
      return
    }
    setBusy(true)
    const result = await perform(
      ['step-definition', 'delete', id, ...(entry.layer === 'user' ? ['--user'] : []), '--yes'],
      t('planner.steps.deleted', 'Step definition deleted')
    )
    setBusy(false)
    if (result !== undefined) {
      onDone(id)
    }
  }

  return (
    <Dialog open={entry !== null} onOpenChange={(open) => !busy && onOpenChange(open)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('planner.steps.deleteTitle', 'Delete step {{value0}}?', { value0: id })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'planner.steps.deleteBody',
              'Every version in the {{value0}} store is deleted. This cannot be undone.',
              { value0: entry?.layer ?? '' }
            )}
            {entry && entry.pinned_by.length > 0
              ? ` ${t('planner.steps.deletePinned', 'Pinned by {{value0}}.', { value0: entry.pinned_by.join(', ') })}`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {t('planner.steps.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {t('planner.steps.deleteConfirm', 'Delete step')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
