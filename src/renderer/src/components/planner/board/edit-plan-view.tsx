import { useId } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { DefaultAgentFields } from '../agents'
import { SubmitButton } from '../ui/SubmitButton'
import type { EditPlanView, PlanDraft, PlanEditState } from './edit-plan-flow'
import type { PlanAgents } from './plan-agents'

/** The form for the plan's name, description, human in the loop and default agents. */
export function EditPlanBody({
  planId,
  draft,
  view,
  state,
  onName,
  onDescription,
  onHitl,
  onAgents,
  onSubmit
}: {
  planId: string
  draft: PlanDraft
  view: EditPlanView
  state: PlanEditState
  onName: (value: string) => void
  onDescription: (value: string) => void
  onHitl: (value: boolean) => void
  onAgents: (value: PlanAgents) => void
  onSubmit: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const saving = view.phase === 'saving'
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!saving) {
          onSubmit()
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {t('planner.board.editPlanTitle', 'Edit plan {{value0}}', { value0: planId })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'planner.board.editPlanSettingsBody',
            'Change the name, the description, whether a person is in the loop or the default agents.'
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-name`}>{t('planner.board.planName', 'Name')}</Label>
        <Input
          id={`${ids}-name`}
          autoComplete="off"
          value={draft.name}
          readOnly={saving}
          disabled={state.readOnly}
          onChange={(event) => onName(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-description`}>
          {t('planner.board.planDescription', 'Description')}
        </Label>
        <Textarea
          id={`${ids}-description`}
          rows={4}
          value={draft.description}
          readOnly={saving}
          disabled={state.readOnly}
          onChange={(event) => onDescription(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <Checkbox
            id={`${ids}-hitl`}
            checked={draft.hitl}
            disabled={state.hitlLocked || saving}
            aria-describedby={state.reason ? `${ids}-hitl-reason` : undefined}
            onCheckedChange={(value) => onHitl(value === true)}
          />
          <Label htmlFor={`${ids}-hitl`} variant="control">
            {t('planner.board.hitlLabel', 'Human in the loop')}
          </Label>
        </div>
        {state.reason ? (
          <p id={`${ids}-hitl-reason`} className="text-xs text-muted-foreground">
            {state.reason}
          </p>
        ) : null}
      </div>
      <DefaultAgentFields
        coordinator={draft.coordinator ?? null}
        worker={draft.worker ?? null}
        disabled={saving}
        onChange={onAgents}
      />
      <div role="status" className="min-h-5 text-[13px] text-muted-foreground">
        {saving ? (
          <p className="flex items-center gap-2">
            <LoadingSpinner />
            {t('planner.board.planEditSaving', 'Saving…')}
          </p>
        ) : null}
      </div>
      {view.phase === 'refused' ? (
        <div className="flex flex-col gap-1">
          <DialogError>{view.refusal.message}</DialogError>
          {view.refusal.kind === 'gate' && view.refusal.decisions.length > 0 ? (
            <ul className="list-disc pl-5 text-xs text-destructive">
              {view.refusal.decisions.map((decision, index) => (
                <li key={`${index}-${decision}`}>{decision}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {view.phase === 'failed' ? <DialogError>{view.error.message}</DialogError> : null}
      <DialogFooter>
        <DialogCancel />
        <SubmitButton type="submit" size="sm" aria-disabled={saving || undefined}>
          {t('planner.board.planEditSave', 'Save')}
        </SubmitButton>
      </DialogFooter>
    </form>
  )
}
