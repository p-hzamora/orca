import { useId, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useTranslate } from '@/i18n/use-translate'
import { SubmitButton } from '../../../ui/SubmitButton'
import type { Scope } from '../../model/workflow-actions'
import { WORKFLOW_ID } from '../domain/group'
import type { GroupPreview } from '../domain/group-types'
import { refusalText } from './group-texts'

export type GroupDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  preview: GroupPreview | 'loading' | null
  initialId: string
  sourceId: string
  taken: ReadonlySet<string>
  error: string | null
  busy: boolean
  onSubmit: (id: string, scope: Scope) => void
}

/** Names the new workflow and shows what moves into it. Key it by the selection so its fields reset. */
export function GroupDialog(props: GroupDialogProps): React.JSX.Element {
  const { open, onOpenChange, preview, initialId, sourceId, taken, error, busy, onSubmit } = props
  const t = useTranslate()
  const idField = useId()
  const problemField = useId()
  const [id, setId] = useState(initialId)
  const [scope, setScope] = useState<Scope>('project')
  const [touched, setTouched] = useState(false)

  const problem = !WORKFLOW_ID.test(id)
    ? t(
        'planner.workflows.group.refusal.idInvalid',
        'Use lowercase letters, digits and hyphens, starting with a letter.'
      )
    : id === sourceId
      ? t('planner.workflows.group.sameId', 'The new workflow cannot have the same ID as this one.')
      : taken.has(id)
        ? t('planner.workflows.group.refusal.idTaken', 'A workflow with this ID already exists.')
        : null
  const shown = touched ? problem : null
  const ready = preview !== null && preview !== 'loading' && preview.ok

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            setTouched(true)
            if (ready && !problem) {
              onSubmit(id, scope)
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {t('planner.workflows.group.title', 'Group into a new workflow')}
            </DialogTitle>
            <DialogDescription>
              {t(
                'planner.workflows.group.body',
                'The selected steps move into a new workflow and one sub-workflow step takes their place.'
              )}
            </DialogDescription>
          </DialogHeader>

          {preview === 'loading' || preview === null ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t('planner.workflows.group.loading', 'Checking the selection…')}
            </p>
          ) : !preview.ok ? (
            <p role="alert" className="text-sm text-destructive">
              {refusalText(t, preview.reason)}
            </p>
          ) : (
            <div className="grid gap-4" aria-busy={busy}>
              <div className="grid gap-1.5">
                <Label htmlFor={idField}>
                  {t('planner.workflows.group.id', 'New workflow ID')}
                </Label>
                <Input
                  id={idField}
                  variant="code"
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  value={id}
                  aria-invalid={shown !== null}
                  aria-describedby={shown ? problemField : undefined}
                  onChange={(e) => setId(e.target.value.toLowerCase())}
                  onBlur={() => setTouched(true)}
                />
                {shown && (
                  <p id={problemField} role="alert" className="text-xs text-destructive">
                    {shown}
                  </p>
                )}
              </div>

              <RadioGroup
                value={scope}
                onValueChange={(v) => setScope(v === 'user' ? 'user' : 'project')}
                aria-label={t('planner.workflows.group.store', 'Store')}
              >
                <Label variant="dialog">
                  <RadioGroupItem value="project" />
                  {t('planner.workflows.new.project', 'this project')}
                </Label>
                <Label variant="dialog">
                  <RadioGroupItem value="user" />
                  {t('planner.workflows.new.user', 'every project (user)')}
                </Label>
              </RadioGroup>

              <div className="grid gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  {t('planner.workflows.group.moved', 'Steps that move')}
                </span>
                <ul className="flex flex-wrap gap-1.5">
                  {preview.movedSteps.map((name) => (
                    <li key={name}>
                      <Badge variant="secondary">{name}</Badge>
                    </li>
                  ))}
                </ul>
                {(preview.inputs.length > 0 || preview.outputs.length > 0) && (
                  <p className="text-xs text-muted-foreground">
                    {t('planner.workflows.group.io', 'Inputs: {{value0}}. Outputs: {{value1}}.', {
                      value0: preview.inputs.join(', ') || '–',
                      value1: preview.outputs.join(', ') || '–'
                    })}
                  </p>
                )}
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost-muted"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {t('planner.workflows.group.cancel', 'Cancel')}
            </Button>
            {ready && (
              <SubmitButton type="submit" disabled={busy} aria-busy={busy}>
                {t('planner.workflows.group.create', 'Create workflow')}
              </SubmitButton>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
