import { useId, useState } from 'react'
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
import type { Plan, WorkflowShow } from '../../../../../shared/planner/planner-types'
import { useCli } from '../lib/use-cli'
import { toPlanSpec, type PlanSpec } from './edit'
import type { EditResult } from './edit-flow'
import { ParamFields } from './ParamFields'

/** Edits a plan before any task starts, by recreating it; the flow rolls back when the create fails. */
export function EditPlan({
  plan,
  open,
  onOpenChange,
  onEdit,
  onSaved
}: {
  plan: Plan
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (original: PlanSpec, edited: PlanSpec) => Promise<EditResult>
  onSaved: () => void
}): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && plan.workflow !== null ? (
        <EditBody
          plan={plan}
          onClose={() => onOpenChange(false)}
          onEdit={onEdit}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  )
}

function EditBody({
  plan,
  onClose,
  onEdit,
  onSaved
}: {
  plan: Plan
  onClose: () => void
  onEdit: (original: PlanSpec, edited: PlanSpec) => Promise<EditResult>
  onSaved: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const hitlId = useId()
  const original = toPlanSpec(plan)
  const [hitl, setHitl] = useState(plan.hitl)
  const [params, setParams] = useState<Record<string, string>>({ ...plan.params })
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Extract<EditResult, { status: 'failed' }> | null>(null)
  const definition = useCli<WorkflowShow>(['workflow', 'show', original.workflow])

  const save = async (): Promise<void> => {
    setBusy(true)
    setFailure(null)
    try {
      const result = await onEdit(original, { ...original, hitl, params })
      if (result.status === 'failed') {
        setFailure(result)
        // The plan list shows what is there now; a removed plan stays on screen here for recovery.
        if (result.rolledBack) {
          onSaved()
        }
        return
      }
      if (result.status === 'saved') {
        onSaved()
      }
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogContent className="sm:max-w-xl">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {t('planner.edit.title', 'Edit {{value0}}', { value0: plan.id })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'planner.edit.description',
              'The plan is recreated with the new values. This works only before any task starts.'
            )}
          </DialogDescription>
        </DialogHeader>
        <ParamFields
          params={definition.data?.workflow.params ?? {}}
          values={params}
          onChange={setParams}
        />
        {definition.error ? <DialogError>{definition.error.message}</DialogError> : null}
        <div className="flex items-center gap-2">
          <Checkbox id={hitlId} checked={hitl} onCheckedChange={(v) => setHitl(v === true)} />
          <Label htmlFor={hitlId} variant="control">
            {t('planner.new.hitl', 'Human in the loop')}
          </Label>
        </div>
        {failure ? (
          <div role="alert" className="flex flex-col gap-1 text-[13px] text-destructive">
            <p>{failure.message}</p>
            {failure.rolledBack ? null : (
              <>
                <p>
                  {t(
                    'planner.edit.rollbackFailed',
                    'The original plan was removed and could not be restored. Create it again with:'
                  )}
                </p>
                <pre className="text-xs break-words whitespace-pre-wrap text-foreground">
                  {t(
                    'planner.edit.recoveryDetails',
                    'ID: {{value0}}\nWorkflow: {{value1}}\nHuman in the loop: {{value2}}\nParameters: {{value3}}\nRequest:\n{{value4}}',
                    {
                      value0: original.id,
                      value1: original.workflow,
                      value2: String(original.hitl),
                      value3: JSON.stringify(original.params),
                      value4: original.request
                    }
                  )}
                </pre>
              </>
            )}
          </div>
        ) : null}
        <DialogFooter>
          <DialogCancel />
          <Button type="submit" size="sm" disabled={busy}>
            {t('planner.edit.save', 'Save')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
