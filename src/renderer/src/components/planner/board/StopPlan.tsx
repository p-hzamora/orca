import { useState } from 'react'
import { CircleStop, Play } from 'lucide-react'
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
import { run, toCliError } from '../lib/planner-client'
import { toastError, toastOk } from '../lib/toasts'
import type { PlannerFlows } from './flows'
import type { KeptClaim, StopResult } from './stop-flow'
import { useCoordinatorOpen } from './use-coordinator-open'

type StopFlows = Pick<PlannerFlows, 'finishRunning' | 'stopNow'>

type StopView =
  | { readonly phase: 'confirm' }
  | { readonly phase: 'stopping' }
  | { readonly phase: 'failed'; readonly message: string }
  | { readonly phase: 'done'; readonly result: StopResult }

/** Stops a plan now or once its running steps finish, and lets a stopped plan continue. */
export function StopPlan({
  planId,
  stopped,
  finished,
  running,
  flows,
  onChanged
}: {
  planId: string
  stopped: boolean
  finished: boolean
  /** Steps that an Orca worker holds. */
  running: number
  flows: StopFlows
  onChanged: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [resuming, setResuming] = useState(false)
  const coordinatorOpen = useCoordinatorOpen(planId)
  // A stopped plan's coordinator starts nothing, so only its workers still count.
  const working = running > 0 || (coordinatorOpen && !stopped && !finished)
  const resume = async (): Promise<void> => {
    setResuming(true)
    try {
      await run(['plan', 'resume', planId, '--yes'])
      toastOk(
        t(
          'planner.stop.resumed',
          'Plan resumed. If no coordinator is working on it, choose Execute plan.'
        )
      )
    } catch (error) {
      toastError(toCliError(error))
    }
    setResuming(false)
    onChanged()
  }
  return (
    <>
      {stopped ? (
        <Button
          type="button"
          variant="outline"
          size="toolbar"
          disabled={resuming}
          title={t('planner.stop.resumeHelp', 'Lets steps start again. It starts no coordinator.')}
          onClick={() => void resume()}
        >
          <Play className="size-3.5" aria-hidden />
          {t('planner.stop.resume', 'Resume')}
        </Button>
      ) : null}
      {working ? (
        <Button
          type="button"
          variant="destructive-chip"
          size="toolbar"
          onClick={() => setOpen(true)}
        >
          <CircleStop className="size-3.5" aria-hidden />
          {stopped ? t('planner.stop.now', 'Stop now') : t('planner.stop.button', 'Stop plan')}
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? (
          <StopPlanBody
            planId={planId}
            canFinish={!stopped}
            running={running}
            flows={flows}
            onChanged={onChanged}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </Dialog>
    </>
  )
}

function StopPlanBody({
  planId,
  canFinish: initialCanFinish,
  running,
  flows,
  onChanged,
  onClose
}: {
  planId: string
  canFinish: boolean
  running: number
  flows: StopFlows
  onChanged: () => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [view, setView] = useState<StopView>({ phase: 'confirm' })
  // The plan reads as stopped halfway through a stop; the choices must not change under it.
  const [canFinish] = useState(initialCanFinish)
  const attempt = async (work: () => Promise<void>): Promise<void> => {
    setView({ phase: 'stopping' })
    try {
      await work()
    } catch (error) {
      setView({ phase: 'failed', message: errorMessage(error) })
    }
    onChanged()
  }
  const stopNow = async (): Promise<void> => {
    setView({ phase: 'done', result: await flows.stopNow(planId) })
  }
  const finish = async (): Promise<void> => {
    await flows.finishRunning(planId)
    toastOk(t('planner.stop.finishing', 'No new step starts. Running steps finish first.'))
    onClose()
  }
  const done = view.phase === 'done'
  const busy = view.phase === 'stopping'
  return (
    <DialogContent className="sm:max-w-lg" busy={busy}>
      <DialogHeader>
        <DialogTitle>
          {done
            ? t('planner.stop.doneTitle', '{{value0}} is stopped', { value0: planId })
            : t('planner.stop.title', 'Stop {{value0}}', { value0: planId })}
        </DialogTitle>
        <DialogDescription>
          {done
            ? t('planner.stop.doneBody', 'No step starts until you resume or execute the plan.')
            : running === 0
              ? t(
                  'planner.stop.onlyCoordinator',
                  'Its coordinator is open. You can continue later.'
                )
              : t('planner.stop.running', '{{count}} steps are running. You can continue later.', {
                  count: running,
                  defaultValue_one: '{{count}} step is running. You can continue later.'
                })}
        </DialogDescription>
      </DialogHeader>
      {done ? null : <StopChoices canFinish={canFinish} />}
      <div role="status" aria-live="polite" className="flex flex-col gap-2 text-[13px]">
        {busy ? (
          <p className="text-muted-foreground">{t('planner.stop.stopping', 'Stopping…')}</p>
        ) : null}
        {view.phase === 'done' ? <StopReport result={view.result} /> : null}
      </div>
      {view.phase === 'failed' ? <DialogError>{view.message}</DialogError> : null}
      <DialogFooter>
        <DialogCancel>
          {done ? t('planner.stop.close', 'Close') : t('planner.stop.keepRunning', 'Keep running')}
        </DialogCancel>
        {done ? null : (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={busy}
            onClick={() => void attempt(stopNow)}
          >
            {t('planner.stop.now', 'Stop now')}
          </Button>
        )}
        {done || !canFinish ? null : (
          <Button type="button" size="sm" disabled={busy} onClick={() => void attempt(finish)}>
            {t('planner.stop.finish', 'Finish running steps')}
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  )
}

function StopChoices({ canFinish }: { canFinish: boolean }): React.JSX.Element {
  const t = useTranslate()
  return (
    <dl className="flex flex-col gap-3 text-[13px]">
      {canFinish ? (
        <div>
          <dt className="font-medium">{t('planner.stop.finish', 'Finish running steps')}</dt>
          <dd className="text-muted-foreground">
            {t(
              'planner.stop.finishHelp',
              'Nothing new starts. Workers finish their step, the coordinator records the results and then ends.'
            )}
          </dd>
        </div>
      ) : null}
      <div>
        <dt className="font-medium">{t('planner.stop.now', 'Stop now')}</dt>
        <dd className="text-muted-foreground">
          {t(
            'planner.stop.nowHelp',
            'Closes the coordinator terminal, stops the workers and cancels every claim, also those made by hand. Those steps start over later. Files the workers changed stay as they are.'
          )}
        </dd>
      </div>
    </dl>
  )
}

function StopReport({ result }: { result: StopResult }): React.JSX.Element {
  const t = useTranslate()
  const coordinatorText = (): string => {
    switch (result.coordinator) {
      case 'closed':
        return t('planner.stop.coordinatorClosed', 'The coordinator terminal is closed.')
      case 'not-running':
        return t('planner.stop.coordinatorGone', 'The coordinator was no longer running.')
      case 'unknown':
        return t(
          'planner.stop.coordinatorUnknown',
          'Orca has no record of a coordinator for this plan. If you see one working in a terminal, close that terminal.'
        )
    }
  }
  return (
    <>
      <p>{coordinatorText()}</p>
      {result.cancelled > 0 ? (
        <p>
          {t(
            'planner.stop.cancelled',
            '{{count}} claims were cancelled. Those steps can start again.',
            {
              count: result.cancelled,
              defaultValue_one: '{{count}} claim was cancelled. That step can start again.'
            }
          )}
        </p>
      ) : null}
      {result.kept.length > 0 ? (
        <>
          <p>{t('planner.stop.keptTitle', 'These steps are still claimed:')}</p>
          <ul className="flex flex-col gap-1.5">
            {result.kept.map((claim) => (
              <KeptClaimRow key={`${claim.task}:${claim.step}`} claim={claim} />
            ))}
          </ul>
        </>
      ) : null}
    </>
  )
}

function KeptClaimRow({ claim }: { claim: KeptClaim }): React.JSX.Element {
  const t = useTranslate()
  const reasonText = (): string => {
    switch (claim.reason) {
      case 'starting':
        return t(
          'planner.stop.keptStarting',
          'Its worker was still starting. Check the workspace for a running agent, then open the step and choose Cancel claim.'
        )
      case 'finished':
        return t(
          'planner.stop.keptFinished',
          'Its worker had already finished, but its result is not recorded. Open the step and complete it with that result, or choose Stop worker and cancel claim to run it again.'
        )
      case 'unconfirmed':
        return t(
          'planner.stop.keptUnconfirmed',
          'Orca could not confirm that its worker stopped. Check its terminal, then open the step and choose Cancel claim.'
        )
    }
  }
  return (
    <li className="flex flex-col gap-0.5 rounded-md bg-muted px-2.5 py-2">
      <span className="font-mono text-xs [overflow-wrap:anywhere]">
        {claim.task} · {claim.step}
      </span>
      <span className="text-xs text-muted-foreground">
        {reasonText()}
        {claim.message ? ` ${claim.message}` : ''}
      </span>
    </li>
  )
}
