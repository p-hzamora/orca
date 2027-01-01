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
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { useBulkDelete, type BulkCheck, type BulkTarget } from '../model/use-bulk-delete'

/** Deletes the chosen workflows; `targets` null keeps it closed. */
export function BulkDeleteDialog({
  targets,
  onAdd,
  onClose,
  onDone
}: {
  targets: readonly BulkTarget[] | null
  /** Chooses more workflows, by ID. */
  onAdd: (ids: readonly string[]) => void
  onClose: () => void
  onDone: () => Promise<void>
}): React.JSX.Element | null {
  return targets ? (
    <BulkDelete targets={targets} onAdd={onAdd} onClose={onClose} onDone={onDone} />
  ) : null
}

function BulkDelete({
  targets,
  onAdd,
  onClose,
  onDone
}: {
  targets: readonly BulkTarget[]
  onAdd: (ids: readonly string[]) => void
  onClose: () => void
  onDone: () => Promise<void>
}): React.JSX.Element {
  const { found, done, remove } = useBulkDelete(targets, onDone)
  return (
    <Dialog open onOpenChange={(open) => !open && done === null && onClose()}>
      <BulkDeleteView
        chosen={targets.length}
        found={found}
        done={done}
        onAdd={onAdd}
        onCancel={onClose}
        onConfirm={() => void remove()}
      />
    </Dialog>
  )
}

export function BulkDeleteView({
  chosen,
  found,
  done,
  onAdd,
  onCancel,
  onConfirm
}: {
  chosen: number
  found: BulkCheck
  done: number | null
  onAdd: (ids: readonly string[]) => void
  onCancel: () => void
  onConfirm: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const busy = done !== null
  const plan = found.status === 'ready' ? found.plan : null
  const count = plan?.remove.length ?? chosen
  return (
    <DialogContent className="sm:max-w-md" busy={busy}>
      <DialogHeader>
        <DialogTitle>
          {t('planner.workflows.bulk.title', 'Delete {{count}} workflows?', {
            count: chosen,
            defaultValue_one: 'Delete {{count}} workflow?'
          })}
        </DialogTitle>
        <DialogDescription>
          {t(
            'planner.workflows.bulk.description',
            'Every version is deleted. This cannot be undone.'
          )}
        </DialogDescription>
      </DialogHeader>
      {found.status === 'failed' ? <DialogError>{found.error.message}</DialogError> : null}
      {found.status === 'checking' ? (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoadingSpinner />
          {t('planner.workflows.bulk.checking', 'Checking what uses them…')}
        </p>
      ) : null}
      {plan ? (
        <div className="scrollbar-sleek flex max-h-80 min-w-0 flex-col gap-4 overflow-y-auto text-sm">
          {plan.remove.length > 0 ? (
            <section className="flex min-w-0 flex-col gap-1">
              <h3 className="text-xs text-muted-foreground">
                {t('planner.workflows.bulk.removed', 'Deleted')}
              </h3>
              <ul className="flex flex-col gap-0.5">
                {plan.remove.map(({ id }) => (
                  <li key={id} className="truncate" title={id}>
                    {id}
                  </li>
                ))}
              </ul>
              {plan.tasks > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {t(
                    'planner.workflows.bulk.tasks',
                    '{{count}} tasks were made from them. They keep their own copy, so nothing changes for them.',
                    {
                      count: plan.tasks,
                      defaultValue_one:
                        '{{count}} task was made from them. It keeps its own copy, so nothing changes for it.'
                    }
                  )}
                </p>
              ) : null}
            </section>
          ) : null}
          {plan.held.length > 0 ? (
            <section className="flex min-w-0 flex-col items-start gap-1">
              <h3 className="text-xs text-muted-foreground">
                {t('planner.workflows.bulk.held', 'Kept, because other workflows run them')}
              </h3>
              <ul className="flex w-full flex-col gap-1">
                {plan.held.map(({ id, by }) => (
                  <li key={id} className="min-w-0">
                    <p className="truncate" title={id}>
                      {id}
                    </p>
                    <p className="text-xs break-words text-muted-foreground">
                      {t('planner.workflows.bulk.usedBy', 'Used by {{value0}}', {
                        value0: by.join(', ')
                      })}
                    </p>
                  </li>
                ))}
              </ul>
              {plan.missing.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="mt-1"
                  disabled={busy}
                  onClick={() => onAdd(plan.missing)}
                >
                  {t('planner.workflows.bulk.addUsers', 'Add the {{count}} that run them', {
                    count: plan.missing.length,
                    defaultValue_one: 'Add the one that runs them'
                  })}
                </Button>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
          {t('planner.workflows.delete.cancel', 'Cancel')}
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={busy || !plan || plan.remove.length === 0}
          aria-busy={busy}
          onClick={onConfirm}
        >
          {busy
            ? t('planner.workflows.bulk.progress', 'Deleting {{value0}} of {{value1}}…', {
                value0: Math.min(done + 1, count),
                value1: count
              })
            : count === 0
              ? t('planner.workflows.table.delete', 'Delete')
              : t('planner.workflows.bulk.confirm', 'Delete {{count}} workflows', {
                  count,
                  defaultValue_one: 'Delete {{count}} workflow'
                })}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
