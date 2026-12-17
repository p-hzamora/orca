import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type { CliError } from '../../../../../shared/planner/planner-types'
import { run, toCliError } from '../lib/planner-client'
import { toastOk } from '../lib/toasts'

type Counts = { evidence_files: number; pins: number; runs: number }

function countsOf(error: CliError | null): Counts | null {
  const m = error?.metadata
  if (!m) {
    return null
  }
  const { evidence_files, pins, runs } = m
  return typeof evidence_files === 'number' && typeof pins === 'number' && typeof runs === 'number'
    ? { evidence_files, pins, runs }
    : null
}

/** Confirms `task delete`: the CLI's refusal without `--yes` is the dry run; unfinished work needs `--force`. */
export function DeleteTask({
  id,
  open,
  onOpenChange,
  onDeleted
}: {
  id: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DeleteBody id={id} onClose={() => onOpenChange(false)} onDeleted={onDeleted} />
      ) : null}
    </Dialog>
  )
}

function DeleteBody({
  id,
  onClose,
  onDeleted
}: {
  id: string
  onClose: () => void
  onDeleted: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const checkId = useId()
  const [dry, setDry] = useState<CliError | null>(null)
  const [forced, setForced] = useState<CliError | null>(null)
  const [force, setForce] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const unfinished = dry?.code === 'task_unfinished'

  useEffect(() => {
    let live = true
    run(['task', 'delete', id], { quiet: true }).catch((error: unknown) => {
      if (live) {
        setDry(toCliError(error))
      }
    })
    return () => {
      live = false
    }
  }, [id])

  useEffect(() => {
    if (!unfinished) {
      return
    }
    let live = true
    run(['task', 'delete', id, '--force'], { quiet: true }).catch((error: unknown) => {
      if (live) {
        setForced(toCliError(error))
      }
    })
    return () => {
      live = false
    }
  }, [id, unfinished])

  const counts = countsOf(dry?.code === 'confirmation_required' ? dry : forced)
  const confirmable = dry?.code === 'confirmation_required' || (unfinished && force)
  const unexpected = dry !== null && dry.code !== 'confirmation_required' && !unfinished

  const remove = async (): Promise<void> => {
    setBusy(true)
    setFailure(null)
    try {
      await run<Counts>(['task', 'delete', id, ...(unfinished ? ['--force'] : []), '--yes'])
      toastOk(t('planner.delete.deleted', 'Deleted task {{value0}}', { value0: id }))
      onDeleted()
      onClose()
    } catch (error) {
      setFailure(toCliError(error).message)
      setBusy(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{t('planner.delete.title', 'Delete {{value0}}?', { value0: id })}</DialogTitle>
        <DialogDescription>
          {dry === null
            ? t('planner.delete.checking', 'Checking what would be removed…')
            : counts
              ? t(
                  'planner.delete.removes',
                  'Removes the task, its event log, {{value0}} evidence file(s), {{value1}} pin(s) and {{value2}} run record(s). This cannot be undone.',
                  { value0: counts.evidence_files, value1: counts.pins, value2: counts.runs }
                )
              : t(
                  'planner.delete.removesPlain',
                  'Removes the task and its event log. This cannot be undone.'
                )}
        </DialogDescription>
      </DialogHeader>
      {unfinished ? (
        <div className="flex items-center gap-2">
          <Checkbox id={checkId} checked={force} onCheckedChange={(v) => setForce(v === true)} />
          <Label htmlFor={checkId} variant="control">
            {t('planner.delete.unfinished', 'Delete unfinished work')}
          </Label>
        </div>
      ) : null}
      {unexpected ? <DialogError>{dry.message}</DialogError> : null}
      {failure ? <DialogError>{failure}</DialogError> : null}
      <DialogFooter>
        <DialogCancel autoFocus />
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={!confirmable || busy}
          onClick={() => void remove()}
        >
          {t('planner.delete.confirm', 'Delete')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
