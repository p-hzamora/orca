import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  LIST_TABLE_ROW_CLASS,
  LIST_TABLE_ROW_DIVIDER_CLASS,
  LIST_TABLE_ROW_SELECTED_CLASS
} from '@/lib/list-interaction/list-table-layout'
import type { WorkflowRow } from '../model/workflow-table'

// Name | Used by | Tasks | Store | Version; a narrow page keeps Name | Used by | Version.
export const WORKFLOW_GRID =
  'grid grid-cols-[minmax(0,1fr)_7rem_5rem_6rem_7.5rem] @max-[40rem]/rail-page:grid-cols-[minmax(0,1fr)_6rem_6.5rem]'
export const WORKFLOW_WIDE_ONLY = '@max-[40rem]/rail-page:hidden'

export function WorkflowTableRow({
  row,
  checked,
  onPick,
  onOpen
}: {
  row: WorkflowRow
  checked: boolean
  /** Checks the row, or with Shift every row from the last one to it. */
  onPick: (row: WorkflowRow, range: boolean) => void
  onOpen: (id: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <li
      onMouseDown={(event) => {
        // Shift-click extends the checks; keep it from also selecting text.
        if (event.shiftKey) {
          event.preventDefault()
        }
      }}
      onClick={(event) => {
        if (event.shiftKey || event.metaKey || event.ctrlKey) {
          onPick(row, event.shiftKey)
        } else {
          onOpen(row.id)
        }
      }}
      className={cn(
        WORKFLOW_GRID,
        LIST_TABLE_ROW_CLASS,
        LIST_TABLE_ROW_DIVIDER_CLASS,
        checked && LIST_TABLE_ROW_SELECTED_CLASS
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <Checkbox
          checked={checked}
          className="scroll-mt-12"
          aria-label={t('planner.workflows.table.select', 'Select {{value0}}', { value0: row.id })}
          onClick={(event) => {
            event.stopPropagation()
            event.preventDefault()
            onPick(row, event.shiftKey)
          }}
        />
        <div className="flex min-w-0 flex-col">
          {/* The keyboard path to open the row: its click reaches the row. */}
          <button
            type="button"
            title={row.id}
            className="max-w-full scroll-mt-12 self-start truncate rounded-sm text-left font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {row.id}
          </button>
          {row.description ? (
            <span className="truncate text-xs text-muted-foreground" title={row.description}>
              {row.description}
            </span>
          ) : null}
        </div>
      </div>
      <span className="truncate text-muted-foreground" title={row.usedBy.join(', ') || undefined}>
        {row.usedBy.length > 0
          ? t('planner.workflows.table.usedByCount', '{{count}} workflows', {
              count: row.usedBy.length,
              defaultValue_one: '{{count}} workflow'
            })
          : '–'}
      </span>
      <span className={cn('text-muted-foreground tabular-nums', WORKFLOW_WIDE_ONLY)}>
        {row.tasks > 0 ? row.tasks : '–'}
      </span>
      <span className={cn('truncate text-muted-foreground', WORKFLOW_WIDE_ONLY)}>
        {row.layer === 'user'
          ? t('planner.steps.scopeUser', 'User')
          : row.layer === 'project'
            ? t('planner.steps.scopeProject', 'Project')
            : row.layer}
      </span>
      <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
        v{row.version}
        <Badge variant={row.status === 'tested' ? 'success' : 'outline'}>{row.status}</Badge>
      </span>
    </li>
  )
}
