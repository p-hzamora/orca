import { useId } from 'react'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { SubmitButton } from '../ui/SubmitButton'
import { RequestEditor } from '../ui/RequestEditor'
import type { CliError } from '#shared/planner/planner-types'
import type { TaskEditRefusal } from '#shared/planner/task-edit'
import type { Repo } from '#shared/repository/repo-types'
import { TaskWiringFields } from './TaskWiringFields'
import { TicketField } from './tickets/TicketField'
import type { TicketDraft } from './tickets/use-ticket-draft'
import type { TaskWiring } from './use-task-wiring'

export type EditTaskView =
  | { phase: 'editing'; invalid?: string; invalidLinks?: string }
  | { phase: 'saving' }
  | { phase: 'refused'; refusal: TaskEditRefusal }
  | { phase: 'failed'; error: CliError }

/** The form for the task's draft; presentational, so a fixture can show every phase. */
export function EditTaskBody({
  taskId,
  draft,
  repo,
  view,
  wiring,
  onSubmit
}: {
  taskId: string
  draft: TicketDraft
  repo: Repo | undefined
  view: EditTaskView
  wiring: TaskWiring
  onSubmit: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const invalid = view.phase === 'editing' ? view.invalid : undefined
  const saving = view.phase === 'saving'
  const busy = saving || draft.read.phase === 'reading' || wiring.reading
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) {
          onSubmit()
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {t('planner.board.editTitle', 'Edit task {{value0}}', { value0: taskId })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'planner.board.editBody',
            'Changes the task in place. The CLI refuses once work started or the plan is compiled.'
          )}
        </DialogDescription>
      </DialogHeader>
      <TicketField draft={draft} repo={repo} disabled={saving} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-request`}>
          {draft.ticket
            ? t('planner.ticket.notes', 'Your notes (optional)')
            : t('planner.board.editRequest', 'Request')}
        </Label>
        <RequestEditor
          id={`${ids}-request`}
          rows={draft.ticket ? 4 : 5}
          required={draft.ticket === null}
          value={draft.notes}
          aria-invalid={Boolean(invalid)}
          aria-describedby={invalid ? `${ids}-error` : undefined}
          readOnly={saving}
          onChange={draft.setNotes}
        />
        <div className="min-h-5" aria-live="polite">
          {invalid ? (
            <p id={`${ids}-error`} className="text-xs text-destructive">
              {invalid}
            </p>
          ) : null}
        </div>
      </div>
      <TaskWiringFields
        wiring={wiring}
        disabled={saving}
        invalid={view.phase === 'editing' ? view.invalidLinks : undefined}
      />
      <div role="status" className="min-h-5 text-[13px] text-muted-foreground">
        {saving ? (
          <p className="flex items-center gap-2">
            <LoadingSpinner />
            {t('planner.board.editSaving', 'Saving…')}
          </p>
        ) : null}
      </div>
      {view.phase === 'refused' ? (
        <div className="flex flex-col gap-1">
          <DialogError>{view.refusal.message}</DialogError>
          {view.refusal.kind === 'invalid' ? (
            <ul className="list-disc pl-5 text-xs text-destructive">
              {view.refusal.errors.map((message, index) => (
                <li key={`${index}:${message}`}>{message}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {view.phase === 'failed' ? <DialogError>{view.error.message}</DialogError> : null}
      <DialogFooter>
        <DialogCancel />
        <SubmitButton type="submit" size="sm" aria-disabled={busy || undefined}>
          {t('planner.board.editSave', 'Save')}
        </SubmitButton>
      </DialogFooter>
    </form>
  )
}
