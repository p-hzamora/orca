import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import type { StoreImportResult } from '../../../../../shared/planner/planner-channels'
import type { StoreImportState } from '../lib/store-import'
import { projectLabel } from '../lib/project-label'

function Counts({ result }: { result: StoreImportResult }): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="min-w-0 break-all font-mono text-xs select-text">{result.from}</p>
      <p>
        {t('planner.import.counts', 'New plans: {{imported}}. Already here: {{alreadyThere}}.', {
          imported: result.imported,
          alreadyThere: result.alreadyThere
        })}
      </p>
      {result.clashes.length > 0 ? (
        <div className="flex flex-col gap-1">
          <p className="font-medium">
            {t('planner.import.clashes', 'Plans with the same id and different content')}
          </p>
          <ul className="list-disc pl-5 text-xs">
            {result.clashes.map((clash) => (
              <li key={`${clash.id}|${clash.sourceProject}|${clash.existingProject}`}>
                {t(
                  'planner.import.clashItem',
                  '{{id}}: {{sourceProject}} and {{existingProject}}',
                  {
                    id: clash.id,
                    sourceProject: clash.sourceProject ? projectLabel(clash.sourceProject) : '-',
                    existingProject: clash.existingProject
                      ? projectLabel(clash.existingProject)
                      : '-'
                  }
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

/** Copies the plans of a project's old `.orca-planner` folder into the store; the source is never changed. */
export function ImportStoreDialog({
  open,
  onOpenChange,
  state,
  onChoose,
  onApply
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  state: StoreImportState
  onChoose: () => void
  onApply: (skipClashes: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const working =
    state.kind === 'picking' || state.kind === 'previewing' || state.kind === 'applying'
  const preview = state.kind === 'preview' ? state.result : null
  const clashes = preview !== null && preview.clashes.length > 0
  const nothingNew = preview !== null && preview.imported === 0 && !clashes
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <DialogContent className="sm:max-w-lg" aria-busy={working}>
          <DialogHeader>
            <DialogTitle>{t('planner.import.title', 'Import plans')}</DialogTitle>
            <DialogDescription>
              {t(
                'planner.import.description',
                'Copies the plans of a project’s old .orca-planner folder into this store. The source is not changed.'
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-16">
            {state.kind === 'picking' || state.kind === 'previewing' ? (
              <p role="status" className="text-sm text-muted-foreground">
                {state.kind === 'picking'
                  ? t('planner.import.picking', 'Choosing a folder')
                  : t('planner.import.previewing', 'Checking plans')}
              </p>
            ) : null}
            {state.kind === 'preview' || state.kind === 'applying' ? (
              <Counts result={state.result} />
            ) : null}
            {state.kind === 'done' ? (
              <p role="status" className="text-sm">
                {state.result.imported === 0 && state.result.alreadyThere > 0
                  ? t('planner.import.alreadyThere', 'These plans are already in the store.')
                  : t('planner.import.done', 'Imported {{imported}} plans.', {
                      imported: state.result.imported
                    })}
              </p>
            ) : null}
            {state.kind === 'error' ? (
              <DialogError>
                {state.error.code === 'import_not_picked'
                  ? t('planner.import.chooseAgain', 'Choose the folder again.')
                  : `${t('planner.import.failed', 'Import failed')}: ${state.error.message}`}
              </DialogError>
            ) : null}
          </div>
          <DialogFooter>
            {state.kind === 'done' ? (
              <DialogCancel>{t('planner.import.close', 'Close')}</DialogCancel>
            ) : (
              <DialogCancel autoFocus={preview !== null} />
            )}
            {state.kind === 'idle' || state.kind === 'error' ? (
              <Button type="button" size="sm" autoFocus onClick={onChoose}>
                {t('planner.import.choose', 'Choose folder...')}
              </Button>
            ) : null}
            {preview !== null && !clashes ? (
              <Button type="button" size="sm" disabled={nothingNew} onClick={() => onApply(false)}>
                {t('planner.import.apply', 'Import')}
              </Button>
            ) : null}
            {clashes ? (
              <Button type="button" size="sm" onClick={() => onApply(true)}>
                {t('planner.import.skipClashes', 'Import the rest, skip clashes')}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
