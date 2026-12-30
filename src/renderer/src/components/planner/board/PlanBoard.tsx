import { lazy, Suspense, useCallback, useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanLink } from '#shared/planner/plan-link-mode'
import { buildLinkView } from '../domain/link-view'
import { PlanGraphBoundary } from '../ui/PlanGraphBoundary'
import { COLUMNS, type ColumnSpec } from './board'
import { GraphTaskCard } from './GraphTaskCard'
import { unlinkedWaits, type PlanCard } from './plan-board'
import { TaskCard } from './TaskCard'
import { TaskCardMenu } from './TaskCardMenu'

const PlanGraph = lazy(() => import('../ui/PlanGraph'))

export type PlanBoardMode = 'board' | 'graph'

function PlanColumn({
  column,
  cards,
  onOpen,
  onEdit,
  onDelete
}: {
  column: ColumnSpec
  cards: readonly PlanCard[]
  onOpen: (taskId: string) => void
  onEdit: (taskId: string) => void
  onDelete: (taskId: string) => void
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
              <TaskCard
                key={card.id}
                card={card}
                column={column}
                onOpen={() => onOpen(card.id)}
                onEdit={() => onEdit(card.id)}
                onDelete={() => onDelete(card.id)}
              />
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
  onOpen,
  onEdit,
  onDelete
}: {
  mode: PlanBoardMode
  cards: readonly PlanCard[]
  links: readonly PlanLink[]
  onOpen: (taskId: string) => void
  onEdit: (taskId: string) => void
  onDelete: (taskId: string) => void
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
  const cardOf = useCallback(
    (id: string): React.ReactNode => {
      const card = cards.find((c) => c.id === id)
      return card ? <GraphTaskCard card={card} /> : null
    },
    [cards]
  )
  const withMenu = useCallback(
    (id: string, node: React.ReactElement): React.ReactNode => (
      <TaskCardMenu
        ticket={cards.find((c) => c.id === id)?.ticket}
        onOpen={() => onOpen(id)}
        onEdit={() => onEdit(id)}
        onDelete={() => onDelete(id)}
      >
        {node}
      </TaskCardMenu>
    ),
    [cards, onOpen, onEdit, onDelete]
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
              <div aria-hidden="true" className="flex-1 animate-pulse rounded-md bg-muted" />
            }
          >
            <PlanGraph
              view={view}
              waitIds={waitIds}
              cardOf={cardOf}
              withMenu={withMenu}
              onOpen={onOpen}
              heightClass="min-h-0 flex-1"
            />
          </Suspense>
        </PlanGraphBoundary>
        <p className="text-xs text-muted-foreground">
          {t(
            'planner.planBoard.graphHint',
            'Double-click a task to open it, or right-click it to edit it. Tasks in the same column can run in parallel; a dashed line means both write the same files.'
          )}
        </p>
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
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
    </div>
  )
}
