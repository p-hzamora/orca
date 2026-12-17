import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { IncompleteStep } from '../../../../../../shared/planner/planner-types'
import type { DraftNode } from '../model/model'
import { useState } from 'react'
import { CliFailure } from '../../lib/planner-client'
import { Labeled, Hint } from './parts'

/** The prompt (and, for a step, its done_when checks) of an imported placeholder step. */
export function PromptFill({
  kind,
  incomplete,
  onFillPrompt
}: {
  kind: DraftNode['kind']
  incomplete: IncompleteStep
  onFillPrompt: (fields: { prompt: string; doneWhen: string[] }) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [prompt, setPrompt] = useState('')
  const [doneWhen, setDoneWhen] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const checks = doneWhen
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const ready = !!prompt.trim() && (kind !== 'task' || checks.length > 0) && !busy
  const save = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const failure = await onFillPrompt({
      prompt: prompt.trim(),
      doneWhen: kind === 'task' ? checks : []
    }).then(
      () => null,
      (e: unknown) => e
    )
    if (failure) {
      setError(
        failure instanceof CliFailure
          ? [failure.error.message, ...(failure.error.next_steps ?? [])].join('\n')
          : String(failure)
      )
    }
    setBusy(false)
  }
  return (
    <section
      aria-label={t('planner.workflows.inspector.fillPrompt', 'Fill the prompt')}
      className="flex flex-col gap-2 rounded-md border border-status-warning-border p-2"
    >
      <Hint>
        {t(
          'planner.workflows.inspector.placeholder',
          '{{value0}} is a placeholder: missing {{value1}}.',
          {
            value0: incomplete.step,
            value1: incomplete.missing.join(', ')
          }
        )}
      </Hint>
      <Labeled label={t('planner.workflows.inspector.prompt', 'Prompt')}>
        <Textarea rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
      </Labeled>
      {kind === 'task' ? (
        <Labeled
          label={t('planner.workflows.inspector.doneWhenLines', 'Done when (one check per line)')}
        >
          <Textarea rows={3} value={doneWhen} onChange={(e) => setDoneWhen(e.target.value)} />
        </Labeled>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs whitespace-pre-line text-destructive">
          {error}
        </p>
      ) : null}
      <Button size="sm" disabled={!ready} onClick={() => void save()}>
        {t('planner.workflows.inspector.savePrompt', 'Save prompt')}
      </Button>
    </section>
  )
}
