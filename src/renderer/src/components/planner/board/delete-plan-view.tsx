import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DialogError } from '@/components/ui/dialog-parts'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanDeleteCounts, PlanDeleteRefusal } from '../../../../../shared/planner/plan-delete'
import type { CliError } from '../../../../../shared/planner/planner-types'

export type DeletePlanView =
  | { phase: 'loading' }
  | { phase: 'confirm'; counts: PlanDeleteCounts; forced: boolean }
  | { phase: 'refused'; refusal: PlanDeleteRefusal }
  | { phase: 'deleting'; forced: boolean }
  | { phase: 'failed'; error: CliError }

function Counts({ counts }: { counts: PlanDeleteCounts }): React.JSX.Element {
  const t = useTranslate()
  const rows: [string, number][] = [
    [t('planner.board.deleteCounts.tasks', 'Tasks'), counts.tasks],
    [t('planner.board.deleteCounts.evidence', 'Evidence files'), counts.evidenceFiles],
    [t('planner.board.deleteCounts.pins', 'Pins'), counts.pins],
    [t('planner.board.deleteCounts.runs', 'Runs'), counts.runs],
    [t('planner.board.deleteCounts.links', 'Links'), counts.links]
  ]
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="font-mono tabular-nums">{value}</dd>
        </div>
      ))}
      {counts.receipt ? (
        <div className="contents">
          <dt className="text-muted-foreground">
            {t('planner.board.deleteCounts.receipt', 'Workspace receipt')}
          </dt>
          <dd>{t('planner.board.deleteCounts.receiptRemoved', 'removed')}</dd>
        </div>
      ) : null}
    </dl>
  )
}

/** The dialog body for the current phase; presentational, so a fixture can show every phase. */
export function DeletePlanBody({
  planId,
  view,
  onConfirm,
  onForce,
  onCancel
}: {
  planId: string
  view: DeletePlanView
  onConfirm: () => void
  onForce: () => void
  onCancel: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const busy = view.phase === 'loading' || view.phase === 'deleting'
  const forcing = (view.phase === 'confirm' || view.phase === 'deleting') && view.forced
  const action =
    view.phase === 'confirm'
      ? 'confirm'
      : view.phase === 'refused' && view.refusal.kind === 'forceable'
        ? 'force'
        : null
  const label =
    action === 'force'
      ? t('planner.board.deleteForceStart', 'Delete anyway…')
      : forcing
        ? t('planner.board.deleteForce', 'Delete plan and its work')
        : t('planner.board.deletePlan', 'Delete plan')
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {forcing
            ? t('planner.board.deleteForceTitle', 'Delete anyway?')
            : t('planner.board.deletePlanTitle', 'Delete plan {{value0}}', { value0: planId })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'planner.board.deletePlanBody',
            'Deletes the plan with all its tasks and their work. This cannot be undone.'
          )}
        </DialogDescription>
      </DialogHeader>
      <div className="flex min-h-28 flex-col gap-3">
        {view.phase === 'confirm' ? <Counts counts={view.counts} /> : null}
        <div role="status" className="text-[13px] text-muted-foreground">
          {busy ? (
            <p className="flex items-center gap-2">
              <LoadingSpinner />
              {view.phase === 'loading'
                ? t('planner.board.deleteChecking', 'Checking what would be removed…')
                : t('planner.board.deleting', 'Deleting…')}
            </p>
          ) : null}
        </div>
        {view.phase === 'refused' ? <DialogError>{view.refusal.message}</DialogError> : null}
        {view.phase === 'failed' ? <DialogError>{view.error.message}</DialogError> : null}
        {forcing && view.phase === 'confirm' ? (
          <p className="text-[13px] text-muted-foreground">
            {t(
              'planner.board.deleteForceNote',
              'The CLI refused a plain delete. Deleting with force removes the work above.'
            )}
          </p>
        ) : null}
      </div>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          size="sm"
          autoFocus
          aria-disabled={view.phase === 'deleting' || undefined}
          onClick={() => {
            if (view.phase !== 'deleting') {
              onCancel()
            }
          }}
        >
          {t('planner.board.deleteCancel', 'Cancel')}
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          aria-disabled={action === null || undefined}
          onClick={() => {
            if (action === 'confirm') {
              onConfirm()
            } else if (action === 'force') {
              onForce()
            }
          }}
        >
          {label}
        </Button>
      </DialogFooter>
    </>
  )
}
