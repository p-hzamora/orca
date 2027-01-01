import { useEffect, useState } from 'react'
import { errorMessage } from '#shared/errors/error-message'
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
import { OrcaStopAdapter } from '../lib/orca'
import { run } from '../lib/planner-client'
import { toastOk } from '../lib/toasts'
import {
  cancelClaimsOf,
  previewDeleteTask,
  type TaskDeletePreview,
  type TaskDeleteStep
} from './delete-task-flow'
import { claimHolder, type OpenClaim } from './release-claim'

type View =
  | { readonly phase: 'loading' }
  | { readonly phase: 'shown'; readonly step: TaskDeleteStep }
  | { readonly phase: 'deleting'; readonly step: TaskDeleteStep }
  | { readonly phase: 'failed'; readonly message: string }

/** Confirms `task delete` with what goes, or says why the task cannot be deleted. */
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
  const [view, setView] = useState<View>({ phase: 'loading' })
  useEffect(() => {
    let live = true
    previewDeleteTask(taskId, run).then(
      (step) => live && setView({ phase: 'shown', step }),
      (error: unknown) => live && setView({ phase: 'failed', message: errorMessage(error) })
    )
    return () => {
      live = false
    }
  }, [taskId])

  const step = view.phase === 'shown' || view.phase === 'deleting' ? view.step : null
  const preview = step?.status === 'preview' ? step.preview : null
  // A claim whose worker is not recorded yet can only be cancelled in its step, with a warning.
  const claims =
    step?.status === 'claimed' &&
    step.claims.every((c) => claimHolder(c.attempt).kind !== 'starting')
      ? step.claims
      : null
  const removeNow = async (shown: TaskDeletePreview): Promise<void> => {
    await run(['task', 'delete', taskId, ...(shown.unfinished ? ['--force'] : []), '--yes'])
    toastOk(t('planner.board.deleteTaskDone', 'Task deleted'))
    onDeleted()
  }
  const act = async (from: TaskDeleteStep, work: () => Promise<void>): Promise<void> => {
    setView({ phase: 'deleting', step: from })
    try {
      await work()
    } catch (error) {
      setView({ phase: 'failed', message: errorMessage(error) })
    }
  }
  const cancelAndRemove = async (held: readonly OpenClaim[]): Promise<void> => {
    const next = await cancelClaimsOf(taskId, held, { run, ...OrcaStopAdapter })
    if (next.status === 'preview') {
      await removeNow(next.preview)
    } else {
      setView({ phase: 'shown', step: next })
    }
  }
  return (
    <DialogContent className="sm:max-w-md" busy={view.phase === 'deleting'}>
      <DialogHeader>
        <DialogTitle>
          {t('planner.board.deleteTaskTitle', 'Delete task {{value0}}', { value0: taskId })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'planner.board.deleteTaskFromPlan',
            'Removes the task from its plan, with its history and evidence. This cannot be undone.'
          )}
        </DialogDescription>
      </DialogHeader>
      {view.phase === 'loading' ? (
        <p role="status" className="text-[13px] text-muted-foreground">
          {t('planner.board.deleteTaskChecking', 'Checking what uses it…')}
        </p>
      ) : null}
      {preview ? <DeleteTaskEffects preview={preview} /> : null}
      {step ? <DeleteTaskRefusal step={step} canCancel={claims !== null} /> : null}
      {view.phase === 'failed' ? <DialogError>{view.message}</DialogError> : null}
      <DialogFooter>
        <DialogCancel />
        {preview ? (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={view.phase === 'deleting'}
            onClick={() => void act({ status: 'preview', preview }, () => removeNow(preview))}
          >
            {t('planner.board.deleteTask', 'Delete task')}
          </Button>
        ) : null}
        {claims ? (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={view.phase === 'deleting'}
            onClick={() => void act({ status: 'claimed', claims }, () => cancelAndRemove(claims))}
          >
            {claims.some((c) => claimHolder(c.attempt).kind === 'worker')
              ? t('planner.board.stopAndDeleteTask', 'Stop worker and delete')
              : t('planner.board.cancelAndDeleteTask', 'Cancel claim and delete')}
          </Button>
        ) : null}
      </DialogFooter>
    </DialogContent>
  )
}

function DeleteTaskEffects({ preview }: { preview: TaskDeletePreview }): React.JSX.Element | null {
  const t = useTranslate()
  const lines = [
    preview.unfinished
      ? t('planner.board.deleteTaskUnfinished', 'This task is not finished.')
      : null,
    preview.evidenceFiles > 0
      ? t('planner.board.deleteTaskEvidence', '{{count}} evidence files are removed.', {
          count: preview.evidenceFiles,
          defaultValue_one: '{{count}} evidence file is removed.'
        })
      : null,
    preview.waitedBy.length > 0
      ? t('planner.board.deleteTaskWaited', 'These tasks no longer wait for it: {{value0}}.', {
          value0: preview.waitedBy.join(', ')
        })
      : null,
    preview.hasWorkspace
      ? t('planner.board.deleteTaskWorkspace', 'Its workspace stays open in Orca.')
      : null
  ].filter((line) => line !== null)
  return lines.length > 0 ? (
    <ul className="flex flex-col gap-1 text-[13px]">
      {lines.map((line) => (
        <li key={line} className="[overflow-wrap:anywhere]">
          {line}
        </li>
      ))}
    </ul>
  ) : null
}

function DeleteTaskRefusal({
  step,
  canCancel
}: {
  step: TaskDeleteStep
  canCancel: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  switch (step.status) {
    case 'preview':
      return null
    case 'claimed': {
      const names = step.claims.map((claim) => claim.step).join(', ')
      return canCancel ? (
        <p className="text-[13px]">
          {t(
            'planner.board.deleteTaskHeld',
            'Someone claimed {{value0}}. Deleting cancels that claim first.',
            { value0: names }
          )}
        </p>
      ) : (
        <DialogError>
          {t(
            'planner.board.deleteTaskStarting',
            'A worker is starting on {{value0}}. Wait until it runs, or open the step and choose Cancel claim.',
            { value0: names }
          )}
        </DialogError>
      )
    }
    case 'used':
      return (
        <DialogError>
          {t(
            'planner.board.deleteTaskUsed',
            'Other tasks use what it produces: {{value0}}. Delete them first.',
            { value0: step.by.join(', ') }
          )}
        </DialogError>
      )
    case 'refused':
      return <DialogError>{step.error.message}</DialogError>
  }
}
