import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogError } from '@/components/ui/dialog-parts'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useTranslate } from '@/i18n/use-translate'
import type { CliError } from '#shared/planner/planner-types'
import { useCli } from '../../lib/use-cli'
import { usageTree, type DeletePreview } from '../model/delete-preview'
import { deleteArgs, type Scope } from '../model/workflow-actions'
import { WorkflowUseTree } from './WorkflowUseTree'

const TASKS_SHOWN = 5

export type DeleteChoice = { version: number | null; force: boolean }

type ViewProps = {
  id: string
  layer: Scope
  /** Every saved version, and the one on screen. */
  versions: readonly number[]
  version: number | undefined
  busy: boolean
  onConfirm: (choice: DeleteChoice) => void
  onCancel: () => void
  onOpen: (id: string, version: number) => void
}

export function DeleteWorkflowDialog({
  open,
  ...view
}: ViewProps & { open: boolean }): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !view.busy && view.onCancel()}>
      {open ? <DeleteWorkflowContent key={view.id} {...view} /> : null}
    </Dialog>
  )
}

function DeleteWorkflowContent(view: ViewProps): React.JSX.Element {
  const { id, layer, versions, version } = view
  const old = version !== undefined && version !== Math.max(...versions)
  const [only, setOnly] = useState(old)
  const target = only && version !== undefined ? version : null
  const preview = useCli<DeletePreview>([...deleteArgs(id, layer, target), '--preview'])
  return (
    <DeleteWorkflowView
      {...view}
      only={only}
      onOnly={setOnly}
      preview={preview.data}
      error={preview.error}
      onConfirm={() =>
        view.onConfirm({ version: target, force: (preview.data?.tasks.length ?? 0) > 0 })
      }
    />
  )
}

/** Says what is deleted and what holds it; presentational, so a fixture can show every case. */
export function DeleteWorkflowView({
  id,
  layer,
  versions,
  version,
  busy,
  only,
  onOnly,
  preview,
  error,
  onConfirm,
  onCancel,
  onOpen
}: Omit<ViewProps, 'onConfirm'> & {
  only: boolean
  onOnly: (only: boolean) => void
  preview: DeletePreview | undefined
  error: CliError | undefined
  onConfirm: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const ids = useId()
  const users = preview ? usageTree(preview) : []
  const tasks = preview?.tasks ?? []
  const names = tasks.map((task) => task.replace(/ \(.*\)$/s, ''))
  const more = names.length - TASKS_SHOWN
  return (
    <DialogContent className="sm:max-w-md" busy={busy}>
      <DialogHeader>
        <DialogTitle>
          {t('planner.workflows.delete.title', 'Delete workflow {{value0}}?', { value0: id })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'planner.workflows.delete.from',
            'It is deleted from the {{value0}} store. This cannot be undone.',
            { value0: layer }
          )}
        </DialogDescription>
      </DialogHeader>
      {versions.length > 1 && version !== undefined ? (
        <RadioGroup
          value={only ? 'one' : 'all'}
          onValueChange={(next) => onOnly(next === 'one')}
          aria-label={t('planner.workflows.delete.which', 'What to delete')}
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem id={`${ids}-all`} value="all" disabled={busy} />
            <Label htmlFor={`${ids}-all`} variant="control">
              {t('planner.workflows.delete.all', 'Every version')}
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id={`${ids}-one`} value="one" disabled={busy} />
            <Label htmlFor={`${ids}-one`} variant="control">
              {t('planner.workflows.delete.one', 'Only version {{value0}}', { value0: version })}
            </Label>
          </div>
        </RadioGroup>
      ) : null}
      {error ? <DialogError>{error.message}</DialogError> : null}
      {!preview && !error ? (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoadingSpinner />
          {t('planner.workflows.delete.checking', 'Checking what uses it…')}
        </p>
      ) : null}
      {users.length > 0 ? (
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-sm">
            {t(
              'planner.workflows.delete.blocked',
              'It cannot be deleted while these workflows run it. Open one to take it out, or delete that one first.'
            )}
          </p>
          <div className="scrollbar-sleek max-h-60 overflow-y-auto">
            <WorkflowUseTree rows={users} onOpen={onOpen} />
          </div>
        </div>
      ) : names.length > 0 ? (
        <p className="text-sm break-words">
          {t(
            'planner.workflows.delete.tasks',
            'Tasks were made from it: {{value0}}. They keep their own copy, so nothing changes for them.',
            {
              value0: [...names.slice(0, TASKS_SHOWN), ...(more > 0 ? [`+${more}`] : [])].join(', ')
            }
          )}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          {t('planner.workflows.delete.cancel', 'Cancel')}
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={busy || !preview || users.length > 0}
          onClick={onConfirm}
        >
          {only
            ? t('planner.workflows.delete.confirmOne', 'Delete version')
            : t('planner.workflows.delete.confirm', 'Delete workflow')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
