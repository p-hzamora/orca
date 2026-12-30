import { Plus, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { RailPageSortHeader } from '@/components/rail-page/RailPageSortHeader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { LIST_TABLE_HEADER_CLASS } from '@/lib/list-interaction/list-table-layout'
import { useListMultiSelection } from '@/lib/list-interaction/use-list-multi-selection'
import type { WorkflowShow } from '#shared/planner/planner-types'
import { matchesWorkflow } from '../../domain/StepBits'
import { PlannerPanelEmpty } from '../../ui/PlannerPanelEmpty'
import type { BulkTarget } from '../model/use-bulk-delete'
import type { Scope } from '../model/workflow-actions'
import {
  sortRows,
  toRow,
  type WorkflowColumn,
  type WorkflowRow,
  type WorkflowSort
} from '../model/workflow-table'
import { BulkDeleteDialog } from './BulkDeleteDialog'
import { NewWorkflow } from './NewWorkflow'
import { WORKFLOW_GRID, WORKFLOW_WIDE_ONLY, WorkflowTableRow } from './WorkflowTableRow'

const COLUMNS: readonly { field: WorkflowColumn; wide?: boolean }[] = [
  { field: 'name' },
  { field: 'usedBy' },
  { field: 'tasks', wide: true },
  { field: 'store', wide: true },
  { field: 'version' }
]

function columnLabel(field: WorkflowColumn, t: Translate): string {
  switch (field) {
    case 'name':
      return t('planner.workflows.table.name', 'Workflow')
    case 'usedBy':
      return t('planner.workflows.table.usedBy', 'Used by')
    case 'tasks':
      return t('planner.workflows.table.tasks', 'Tasks')
    case 'store':
      return t('planner.workflows.table.store', 'Store')
    case 'version':
      return t('planner.workflows.table.version', 'Version')
  }
}

const rowKey = (row: WorkflowRow): string => row.id
// The selection stays until it is cleared or used, wherever the next click lands.
const wholePage = (): Element => document.body

function targetOf(row: WorkflowRow): BulkTarget {
  return { id: row.id, scope: row.layer === 'user' ? 'user' : 'project' }
}

/** Every workflow, to open one or to delete several at once. */
export function WorkflowTable({
  workflows,
  loading,
  naming,
  onNaming,
  onCreate,
  onOpen,
  refetch
}: {
  workflows: readonly WorkflowShow[]
  loading: boolean
  naming: boolean
  onNaming: (naming: boolean) => void
  onCreate: (id: string, scope: Scope) => void
  onOpen: (id: string) => void
  refetch: () => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<WorkflowSort>({ field: 'name', direction: 'asc' })
  const [deleting, setDeleting] = useState<readonly BulkTarget[] | null>(null)
  const rows = useMemo(
    () => sortRows(workflows.filter((w) => matchesWorkflow(w, query)).map(toRow), sort),
    [workflows, query, sort]
  )
  const { selectedKeys, selectedItems, ...selection } = useListMultiSelection({
    items: rows,
    getKey: rowKey,
    getScope: wholePage,
    additiveRange: true
  })
  const all = rows.length > 0 && selectedKeys.size === rows.length

  return (
    <section
      aria-label={t('planner.workflows.title', 'Workflows')}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 px-(--rail-page-gutter) py-1.5">
        {naming ? (
          <NewWorkflow
            taken={workflows.map((w) => w.workflow.id)}
            onCancel={() => onNaming(false)}
            onCreate={onCreate}
          />
        ) : (
          <>
            <search className="relative w-64 min-w-0">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                type="text"
                value={query}
                inset="leadingIcon"
                density="compact"
                aria-label={t('planner.workflows.table.search', 'Search workflows')}
                placeholder={t('planner.workflows.table.searchPlaceholder', 'Search workflows…')}
                onChange={(event) => setQuery(event.target.value)}
              />
            </search>
            <span role="status" className="text-xs font-medium tabular-nums empty:hidden">
              {selectedKeys.size > 0
                ? t('planner.workflows.table.selected', '{{value0}} selected', {
                    value0: selectedKeys.size
                  })
                : null}
            </span>
            {selectedKeys.size > 0 ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="toolbar"
                  onClick={() => setDeleting(selectedItems.map(targetOf))}
                >
                  <Trash2 aria-hidden />
                  {t('planner.workflows.table.delete', 'Delete')}
                </Button>
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="toolbar"
                  onClick={() => selection.clearSelection()}
                >
                  {t('planner.workflows.table.clear', 'Clear')}
                </Button>
              </>
            ) : null}
            <Button type="button" size="toolbar" className="ml-auto" onClick={() => onNaming(true)}>
              <Plus aria-hidden />
              {t('planner.workflows.table.new', 'New workflow')}
            </Button>
          </>
        )}
      </div>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto" aria-busy={loading}>
        {workflows.length === 0 && !loading ? (
          <PlannerPanelEmpty
            title={t('planner.workflows.emptyTitle', 'No workflows yet')}
            body={t('planner.workflows.emptyBody', 'Reusable workflows appear here.')}
          />
        ) : (
          <>
            <div className={cn(WORKFLOW_GRID, LIST_TABLE_HEADER_CLASS)}>
              {COLUMNS.map(({ field, wide }) => (
                <span
                  key={field}
                  className={cn('flex min-w-0 items-center gap-3', wide && WORKFLOW_WIDE_ONLY)}
                >
                  {field === 'name' ? (
                    <Checkbox
                      checked={all ? true : selectedKeys.size > 0 ? 'indeterminate' : false}
                      disabled={rows.length === 0}
                      aria-label={t('planner.workflows.table.selectAll', 'Select all workflows')}
                      onCheckedChange={() => selection.setAllSelected(!all)}
                    />
                  ) : null}
                  <RailPageSortHeader
                    field={field}
                    label={columnLabel(field, t)}
                    sort={sort}
                    onSort={(next) =>
                      setSort({
                        field: next,
                        direction: sort.field === next && sort.direction === 'asc' ? 'desc' : 'asc'
                      })
                    }
                  />
                </span>
              ))}
            </div>
            <ul aria-label={t('planner.workflows.title', 'Workflows')}>
              {rows.map((row) => (
                <WorkflowTableRow
                  key={row.id}
                  row={row}
                  checked={selectedKeys.has(row.id)}
                  onPick={(picked, range) =>
                    range
                      ? selection.updateSelectionForGesture(
                          { shiftKey: true, metaKey: false, ctrlKey: false },
                          picked
                        )
                      : selection.toggleSelection(picked)
                  }
                  onOpen={onOpen}
                />
              ))}
            </ul>
            {workflows.length > 0 && rows.length === 0 ? (
              <p className="px-(--rail-page-gutter) py-6 text-center text-sm text-muted-foreground">
                {t('planner.workflows.table.noMatches', 'No workflows match')}
              </p>
            ) : null}
          </>
        )}
      </div>
      <BulkDeleteDialog
        targets={deleting}
        onAdd={(ids) =>
          setDeleting([
            ...(deleting ?? []),
            ...workflows.filter((w) => ids.includes(w.workflow.id)).map((w) => targetOf(toRow(w)))
          ])
        }
        onClose={() => setDeleting(null)}
        onDone={async () => {
          await refetch()
          selection.clearSelection()
          setDeleting(null)
        }}
      />
    </section>
  )
}
