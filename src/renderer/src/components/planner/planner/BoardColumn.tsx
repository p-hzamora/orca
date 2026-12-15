import { useTranslate } from '@/i18n/use-translate'
import type { Card, ColumnSpec } from './board'
import { TaskCard } from './TaskCard'

type Group = { instance: string; cards: readonly Card[] }

/** One status column. `groups` is set when the board groups sub-workflow tasks by instance. */
export function BoardColumn({
  column,
  cards,
  groups,
  instances,
  openKey,
  onOpen
}: {
  column: ColumnSpec
  cards: readonly Card[]
  groups: readonly Group[] | null
  instances: Readonly<Record<string, string>> | undefined
  openKey: string | null
  onOpen: (card: Card) => void
}): React.JSX.Element {
  const t = useTranslate()
  const headingId = `planner-column-${column.id}`
  const renderCard = (card: Card): React.JSX.Element => (
    <TaskCard
      key={card.key}
      card={card}
      column={column}
      instances={instances}
      active={card.key === openKey}
      onOpen={() => onOpen(card)}
    />
  )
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
      <div className="scrollbar-sleek min-h-0 flex-1 overflow-y-auto px-2 pb-2 [content-visibility:auto] [contain-intrinsic-size:auto_240px]">
        {cards.length === 0 ? (
          <p className="px-1 py-1 text-xs text-muted-foreground/80">
            {t('planner.board.columnEmpty', 'No tasks')}
          </p>
        ) : groups ? (
          <div className="flex flex-col gap-3">
            {groups.map((group) => (
              <div key={group.instance} className="flex flex-col gap-1.5">
                <h3 className="truncate px-1 font-mono text-2xs text-muted-foreground">
                  {group.instance || t('planner.board.topLevel', 'top level')}
                </h3>
                <ul className="flex flex-col gap-1.5">{group.cards.map(renderCard)}</ul>
              </div>
            ))}
          </div>
        ) : (
          <ul className="flex flex-col gap-1.5">{cards.map(renderCard)}</ul>
        )}
      </div>
    </section>
  )
}
