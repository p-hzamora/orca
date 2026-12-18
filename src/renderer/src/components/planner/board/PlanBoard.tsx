import { lazy, Suspense, useCallback, useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanLink } from '../../../../../shared/planner/plan-link-mode'
import { buildLinkView } from '../domain/link-view'
import { PlanGraphBoundary } from '../ui/PlanGraphBoundary'
import { COLUMNS, type Column, type ColumnSpec } from './board'
import { unlinkedWaits, type PlanCard } from './plan-board'
import { TaskCard } from './TaskCard'

const PlanGraph = lazy(() => import('../ui/PlanGraph'))

export type PlanBoardMode = 'board' | 'graph'

const NODE_BORDER: Record<Column, string> = {
  blocked: '!border-muted-foreground',
  ready: '!border-callout-note',
  running: '!border-status-warning',
  waiting: '!border-agent-question',
  failed: '!border-destructive',
  done: '!border-status-success'
}

function PlanColumn({
  column,
  cards,
  onOpen
}: {
  column: ColumnSpec
  cards: readonly PlanCard[]
  onOpen: (taskId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const headingId = `planner-plan-column-${column.id}`
  return (
    <section
      aria-labelledby={headingId}
      className="flex min-h-0 min-w-0 flex-col rounded-lg border border-border bg-card/40"
    >
      <h2
        id={headingId}
        className="flex items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground"
      >
        <span className="flex items-center gap-1.5">
          <span aria-hidden className={`size-2 rounded-full ${column.dotClass}`} />
          {t(column.labelKey, column.labelDefault)}
        </span>
        <span className="tabular-nums">{cards.length}</span>
      </h2>
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {cards.length === 0 ? (
          <p className="px-1 py-1 text-xs text-muted-foreground/80">
            {t('planner.planBoard.columnEmpty', 'No tasks')}
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {cards.map((card) => (
              <TaskCard key={card.id} card={card} column={column} onOpen={() => onOpen(card.id)} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** The plan's tasks, by status columns or as the graph of their links. Data in through props. */
export function PlanBoard({
  mode,
  cards,
  links,
  onOpen
}: {
  mode: PlanBoardMode
  cards: readonly PlanCard[]
  links: readonly PlanLink[]
  onOpen: (taskId: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const { view, waitIds } = useMemo(() => {
    const taskIds = cards.map((c) => c.id)
    const shown = new Set(taskIds)
    const real = links.filter((l) => shown.has(l.fromTask) && shown.has(l.toTask))
    // Drawn as links so that tasks sharing a column are the ones that can run in parallel.
    const waits = unlinkedWaits(cards, real).map((w): PlanLink => ({
      fromTask: w.from,
      toTask: w.to,
      outputs: [],
      mode: 'after-task',
      metadata: {}
    }))
    return {
      view: buildLinkView({ taskIds, links: [...real, ...waits] }),
      waitIds: new Set(waits.map((w) => `${w.fromTask}->${w.toTask}`))
    }
  }, [cards, links])
  const columnOf = useMemo(() => new Map(cards.map((c) => [c.id, c.column])), [cards])
  const classOf = useCallback(
    (id: string): string | undefined => {
      const column = columnOf.get(id)
      return column ? `!border-2 ${NODE_BORDER[column]}` : undefined
    },
    [columnOf]
  )
  if (mode === 'graph') {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-(--rail-page-gutter)">
        <PlanGraphBoundary
          fallback={
            <p className="text-xs text-muted-foreground">
              {t('planner.planBoard.graphFailed', 'The graph could not load; use the board view')}
            </p>
          }
        >
          <Suspense
            fallback={
              <div aria-hidden="true" className="h-96 w-full animate-pulse rounded-md bg-muted" />
            }
          >
            <PlanGraph view={view} waitIds={waitIds} classOf={classOf} heightClass="h-96" />
          </Suspense>
        </PlanGraphBoundary>
        <p className="text-xs text-muted-foreground">
          {t(
            'planner.planBoard.graphLegend',
            'Tasks in the same column can run in parallel. A dashed line means the task waits because both write the same files.'
          )}
        </p>
        <ul
          aria-label={t('planner.planBoard.tasks', 'Tasks')}
          className="m-0 flex list-none flex-wrap gap-1.5 p-0"
        >
          {cards.map((card) => {
            const column = COLUMNS.find((c) => c.id === card.column)
            return (
              <li key={card.id}>
                <button
                  type="button"
                  onClick={() => onOpen(card.id)}
                  className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs outline-none hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span aria-hidden className={`size-2 rounded-full ${column?.dotClass ?? ''}`} />
                  <span className="font-mono">{card.id}</span>
                  <span className="text-muted-foreground">
                    {column ? t(column.labelKey, column.labelDefault) : ''}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    )
  }
  return (
    <div className="min-h-0 flex-1 scrollbar-sleek overflow-auto p-(--rail-page-gutter)">
      <div className="grid min-h-0 min-w-[1000px] grid-cols-6 gap-2.5">
        {COLUMNS.map((column) => (
          <PlanColumn
            key={column.id}
            column={column}
            cards={cards.filter((c) => c.column === column.id)}
            onOpen={onOpen}
          />
        ))}
      </div>
    </div>
  )
}
