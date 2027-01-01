import { useState } from 'react'
import { FileText, Hand, RotateCcw, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '#shared/planner/planner-types'
import { BRIEF_HINT } from '../domain/brief'
import { dispatchCommand, nextAssignment, openAttempt, stepWorker, type Card } from './board'
import { StepModelField } from './StepModelField'
import { SectionTitle } from '../ui/SectionTitle'
import { ActionError, CopyBlock } from './drawer-parts'
import { StepEvidenceForm } from './StepEvidenceForm'
import { CancelClaim } from './CancelClaim'
import { useStepActions } from './use-step-actions'

type StepCardData = Extract<Card, { type: 'step' }>

export function StepBody({
  task,
  card,
  onChanged
}: {
  task: Task
  card: StepCardData
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const actions = useStepActions({ task: task.id, card, onChanged })
  const { step, key } = card
  const def = step.spec
  const open = openAttempt(step)
  const last = step.attempts.at(-1)
  const [reason, setReason] = useState('')
  const [worker, setWorker] = useState('you')
  const [brief, setBrief] = useState<string | null>(null)
  const busy = actions.pending !== null
  const dispatch = dispatchCommand({
    task: task.id,
    step: key,
    assignment: nextAssignment(key, step),
    worker: stepWorker(step)
  })
  const unfinished = card.column !== 'done' && !card.skipped

  return (
    <>
      <p className="leading-relaxed">{def.objective}</p>
      {card.column !== 'running' && unfinished ? (
        <StepModelField step={step} project={task.project} disabled={busy} onPick={actions.model} />
      ) : null}
      <StepEvidenceForm card={card} actions={actions} />
      {step.attempts.length > 0 ? (
        <section className="flex flex-col gap-1.5">
          <SectionTitle>{t('planner.drawer.attempts', 'Attempts')}</SectionTitle>
          <ul className="flex flex-col gap-1.5">
            {step.attempts.map((a) => (
              <li
                key={a.assignment}
                className="flex flex-col gap-0.5 rounded-md bg-muted px-2.5 py-2"
              >
                <span className="font-mono text-xs">
                  {a.assignment} · {a.worker}
                </span>
                <span className={a.failure ? 'text-destructive' : 'text-muted-foreground'}>
                  {a.failure
                    ? t('planner.drawer.attemptFailed', 'failed: {{value0}}', { value0: a.failure })
                    : a.evidence
                      ? t('planner.drawer.attemptDone', 'completed with evidence')
                      : a.cancelled
                        ? t('planner.drawer.attemptCancelled', 'cancelled')
                        : t('planner.drawer.attemptRunning', 'running')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {brief !== null ? (
        <CopyBlock
          title={t('planner.drawer.executorBrief', 'Executor brief')}
          label={t('planner.drawer.copyBrief', 'Copy the executor brief')}
          text={brief}
        />
      ) : null}
      {unfinished ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t('planner.brief.hint', BRIEF_HINT)}
        </p>
      ) : null}
      {card.column === 'ready' || card.column === 'blocked' ? (
        <CopyBlock
          title={t('planner.drawer.orcaDispatch', 'Orca dispatch')}
          label={t('planner.drawer.copyDispatch', 'Copy the orca dispatch command')}
          text={dispatch}
          code
        />
      ) : null}
      <ActionError actions={actions} />
      <div className="mt-auto flex flex-col gap-2 pt-1">
        {card.column === 'ready' ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (worker.trim()) {
                void actions.claim({ worker: worker.trim() })
              }
            }}
          >
            <Input
              aria-label={t('planner.drawer.claimAs', 'Claim as')}
              density="compact"
              className="w-32"
              autoComplete="off"
              value={worker}
              onChange={(e) => setWorker(e.target.value)}
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={busy || !worker.trim()}
            >
              <Hand aria-hidden />
              {t('planner.drawer.claim', 'Claim')}
            </Button>
          </form>
        ) : null}
        {open ? (
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              if (reason.trim()) {
                void actions.fail({ reason })
              }
            }}
          >
            <Input
              aria-label={t('planner.drawer.failReason', 'Failure reason')}
              placeholder={t('planner.drawer.failPlaceholder', 'Why it failed')}
              density="compact"
              autoComplete="off"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button type="submit" variant="outline" size="sm" disabled={busy || !reason.trim()}>
              <XCircle aria-hidden />
              {t('planner.drawer.fail', 'Fail')}
            </Button>
          </form>
        ) : null}
        {open ? <CancelClaim key={open.assignment} attempt={open} actions={actions} /> : null}
        {card.column === 'failed' && last ? (
          <Button type="button" size="sm" disabled={busy} onClick={() => void actions.retry()}>
            <RotateCcw aria-hidden />
            {t('planner.drawer.retry', 'Retry')}
          </Button>
        ) : null}
        {unfinished ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void actions.loadBrief().then(setBrief)}
          >
            <FileText aria-hidden />
            {t('planner.drawer.brief', 'Brief')}
          </Button>
        ) : null}
      </div>
    </>
  )
}
