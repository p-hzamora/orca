import { useId, useState } from 'react'
import { CheckCheck, FileText, Hand, RotateCcw, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type { Plan } from '../../../../../shared/planner/planner-types'
import { BRIEF_HINT } from '../domain/brief'
import { dispatchCommand, nextAssignment, openAttempt, type Card } from './board'
import { SectionTitle } from '../ui/SectionTitle'
import { ActionError, CopyBlock } from './drawer-parts'
import { useTaskActions } from './use-task-actions'

type TaskCardData = Extract<Card, { type: 'task' }>

export function TaskBody({
  plan,
  card,
  onChanged
}: {
  plan: Plan
  card: TaskCardData
  onChanged: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const actions = useTaskActions({ plan: plan.id, card, onChanged })
  const { task, key } = card
  const def = task.definition
  const open = openAttempt(task)
  const last = task.attempts.at(-1)
  const recorded = task.attempts.findLast((a) => a.evidence)?.evidence
  const [outputs, setOutputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(def.outputs.map((o) => [o, recorded?.outputs[o] ?? '']))
  )
  const [checks, setChecks] = useState<string[]>(() =>
    def.criteria.map((c) => recorded?.criteria[c] ?? '')
  )
  const [reason, setReason] = useState('')
  const [worker, setWorker] = useState('you')
  const [brief, setBrief] = useState<string | null>(null)
  const editable = open !== undefined
  const busy = actions.pending !== null
  const missing =
    def.outputs.filter((o) => !outputs[o]?.trim()).length + checks.filter((c) => !c.trim()).length
  const dispatch = dispatchCommand({
    plan: plan.id,
    task: key,
    assignment: nextAssignment(key, task),
    worker: def.worker
  })
  const unfinished = card.column !== 'done' && !card.skipped

  return (
    <>
      <p className="leading-relaxed">{def.objective}</p>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (open && missing === 0) {
            void actions.complete({
              evidence: def.outputs.map((name) => ({ name, path: outputs[name] ?? '' })),
              checks
            })
          }
        }}
      >
        {def.outputs.length > 0 ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold text-muted-foreground">
              {t('planner.drawer.outputs', 'Outputs')}
            </legend>
            {def.outputs.map((name) => (
              <div key={name} className="flex flex-col gap-1">
                <Label htmlFor={`${ids}-out-${name}`} variant="settings">
                  <span className="font-mono">{name}</span>
                </Label>
                <Input
                  id={`${ids}-out-${name}`}
                  variant="code"
                  density="compact"
                  autoComplete="off"
                  spellCheck={false}
                  readOnly={!editable}
                  title={outputs[name] || undefined}
                  placeholder={
                    editable
                      ? t('planner.drawer.outputPlaceholder', 'Absolute path, branch or URL')
                      : ''
                  }
                  value={outputs[name] ?? ''}
                  onChange={(e) => setOutputs({ ...outputs, [name]: e.target.value })}
                />
              </div>
            ))}
          </fieldset>
        ) : null}
        {def.criteria.length > 0 ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-semibold text-muted-foreground">
              {t('planner.drawer.criteria', 'Done when · evidence')}
            </legend>
            {def.criteria.map((criterion, i) => (
              <div key={criterion} className="flex flex-col gap-1">
                <Label htmlFor={`${ids}-check-${i}`} variant="dialog">
                  {i + 1}. {criterion}
                </Label>
                <Input
                  id={`${ids}-check-${i}`}
                  density="compact"
                  autoComplete="off"
                  readOnly={!editable}
                  placeholder={editable ? t('planner.drawer.notePlaceholder', 'Evidence note') : ''}
                  value={checks[i] ?? ''}
                  onChange={(e) => setChecks(checks.map((x, j) => (j === i ? e.target.value : x)))}
                />
              </div>
            ))}
          </fieldset>
        ) : null}
        {open ? (
          <Button type="submit" size="sm" disabled={missing > 0 || busy}>
            <CheckCheck aria-hidden />
            {t('planner.drawer.complete', 'Complete')}
            {missing > 0 ? (
              <span className="text-xs opacity-80">
                {t('planner.drawer.fieldsLeft', '{{count}} left', { count: missing })}
              </span>
            ) : null}
          </Button>
        ) : null}
      </form>
      {task.attempts.length > 0 ? (
        <section className="flex flex-col gap-1.5">
          <SectionTitle>{t('planner.drawer.attempts', 'Attempts')}</SectionTitle>
          <ul className="flex flex-col gap-1.5">
            {task.attempts.map((a) => (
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
