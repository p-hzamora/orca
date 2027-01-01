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
import { plannerClient, toCliError } from '../lib'
import { toastError, toastOk } from '../lib/toasts'
import { pruneCommands, pruneSummary, type Pruned } from './prune'
import type { Scope } from '../domain/scope'

type PruneDialogProps = {
  open: boolean
  scope: Scope
  onOpenChange: (open: boolean) => void
  onDone: () => void
}

export function PruneDialog({
  open,
  scope,
  onOpenChange,
  onDone
}: PruneDialogProps): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)

  const where =
    scope === 'all'
      ? t('planner.steps.pruneBoth', 'the project and user stores')
      : scope === 'project'
        ? t('planner.steps.pruneProject', 'the project store')
        : t('planner.steps.pruneUser', 'the user store')

  const confirm = async (): Promise<void> => {
    setBusy(true)
    const results: Pruned[] = []
    try {
      for (const args of pruneCommands(scope)) {
        results.push(await plannerClient<Pruned>(args))
      }
      const { removed, kept } = pruneSummary(results)
      const keptText = kept.map((k) => `${k.ref} (${k.users.join(', ')})`).join('; ')
      toastOk(
        removed.length === 0
          ? t('planner.steps.pruneNothing', 'No old versions to prune')
          : t('planner.steps.pruned', 'Pruned {{value0}}', { value0: removed.join(', ') }) +
              (keptText
                ? ` · ${t('planner.steps.pruneKept', 'Kept, in use: {{value0}}', { value0: keptText })}`
                : '')
      )
      setBusy(false)
      onOpenChange(false)
      onDone()
    } catch (error) {
      setBusy(false)
      toastError(toCliError(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('planner.steps.pruneTitle', 'Prune old versions?')}</DialogTitle>
          <DialogDescription>
            {t(
              'planner.steps.pruneBody',
              'Deletes the old step versions in {{value0}} that no saved workflow pins. This cannot be undone, and unsaved edits do not count as pins.',
              { value0: where }
            )}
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
            {t('planner.steps.pruneConfirm', 'Prune')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
