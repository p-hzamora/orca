import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { parseRef, type UseRow } from '../model/delete-preview'

/** The workflows that use one, nested by who uses whom; each opens at the version that does. */
export function WorkflowUseTree({
  rows,
  onOpen
}: {
  rows: readonly UseRow[]
  onOpen: (id: string, version: number) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ul className="flex min-w-0 flex-col gap-1">
      {rows.map((row) => {
        const { id, version } = parseRef(row.workflow)
        return (
          <li key={row.key} className="min-w-0">
            <div className="flex min-h-6 min-w-0 items-center gap-2 text-sm">
              <span className="truncate" title={row.workflow}>
                {id}
              </span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {t('planner.new.versionN', 'v{{value0}}', { value0: version })}
              </span>
              {row.project ? (
                <span
                  className="ml-auto truncate text-xs text-muted-foreground"
                  title={row.project}
                >
                  {row.project}
                </span>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="ml-auto shrink-0"
                  aria-label={t('planner.workflows.delete.openOne', 'Open {{value0}}', {
                    value0: row.workflow
                  })}
                  onClick={() => onOpen(id, version)}
                >
                  {t('planner.workflows.delete.open', 'Open')}
                </Button>
              )}
            </div>
            {row.users.length > 0 ? (
              <div className="mt-1 ml-1.5 border-l border-border pl-3">
                <WorkflowUseTree rows={row.users} onOpen={onOpen} />
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
