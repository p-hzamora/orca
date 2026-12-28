import { useId, useState } from 'react'
import { CheckCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { openAttempt, type Card } from './board'
import type { StepActions } from './use-step-actions'

/** The outputs and checks a step is completed with; read-only unless an attempt is open. */
export function StepEvidenceForm({
  card,
  actions
}: {
  card: Extract<Card, { type: 'step' }>
  actions: StepActions
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const { step } = card
  const def = step.spec
  const open = openAttempt(step)
  const recorded = step.attempts.findLast((a) => a.evidence)?.evidence
  const [outputs, setOutputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(def.outputs.map((o) => [o, recorded?.outputs[o] ?? '']))
  )
  const [checks, setChecks] = useState<string[]>(() =>
    def.criteria.map((c) => recorded?.criteria[c] ?? '')
  )
  const editable = open !== undefined
  const busy = actions.pending !== null
  const missing =
    def.outputs.filter((o) => !outputs[o]?.trim()).length + checks.filter((c) => !c.trim()).length

  return (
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
  )
}
