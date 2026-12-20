import { useId } from 'react'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectSelect } from '../ui/ProjectSelect'
import type { ProjectChoice } from '../lib/use-project-choices'
import { SubmitButton } from '../ui/SubmitButton'
import { RequestEditor } from '../ui/RequestEditor'
import type { CliError } from '../../../../../shared/planner/planner-types'
import type { TaskEditRefusal } from '../../../../../shared/planner/task-edit'

export type EditTaskView =
  | { phase: 'editing'; invalid?: string }
  | { phase: 'saving' }
  | { phase: 'refused'; refusal: TaskEditRefusal }
  | { phase: 'failed'; error: CliError }

/** The form for the draft request; presentational, so a fixture can show every phase. */
export function EditTaskBody({
  taskId,
  draft,
  view,
  onDraft,
  onSubmit,
  project
}: {
  taskId: string
  draft: string
  view: EditTaskView
  onDraft: (value: string) => void
  onSubmit: () => void
  /** The task's project field; omitted where the project is not editable (fixtures). */
  project?: {
    value: string
    onChange: (path: string) => void
    choices: readonly ProjectChoice[]
    extra: string | undefined
    editable: boolean
    reason: string | undefined
    onChooseFolder: () => void
  }
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const invalid = view.phase === 'editing' ? view.invalid : undefined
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
          {t('planner.board.editTitle', 'Edit task {{value0}}', { value0: taskId })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'planner.board.editBody',
            'Changes the request in place. The CLI refuses once work started or the plan is compiled.'
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${ids}-request`}>{t('planner.board.editRequest', 'Request')}</Label>
        <RequestEditor
          id={`${ids}-request`}
          rows={8}
          required
          value={draft}
          aria-invalid={Boolean(invalid)}
          aria-describedby={invalid ? `${ids}-error` : undefined}
          readOnly={saving}
          onChange={onDraft}
        />
        <div className="min-h-5" aria-live="polite">
          {invalid ? (
            <p id={`${ids}-error`} className="text-xs text-destructive">
              {invalid}
            </p>
          ) : null}
        </div>
      </div>
      {project ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${ids}-project`}>{t('planner.project.label', 'Project')}</Label>
          <ProjectSelect
            id={`${ids}-project`}
            value={project.value}
            onChange={project.onChange}
            onChooseFolder={project.onChooseFolder}
            choices={project.choices}
            extra={project.extra}
            disabled={!project.editable}
            disabledReason={project.reason}
          />
        </div>
      ) : null}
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
        <SubmitButton type="submit" size="sm" aria-disabled={saving || undefined}>
          {t('planner.board.editSave', 'Save')}
        </SubmitButton>
      </DialogFooter>
    </form>
  )
}
