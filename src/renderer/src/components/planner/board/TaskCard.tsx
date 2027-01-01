import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { TicketKey } from '../ui/TicketKey'
import { PlannerProjectBadge } from '../ui/PlannerProjectBadge'
import type { ColumnSpec } from './board'
import type { PlanCard } from './plan-board'
import { TaskCardMenu } from './TaskCardMenu'

/** One task of the plan: a single button that opens the task's steps, with a right-click menu. Status is the column plus the dot. */
export function TaskCard({
  card,
  column,
  onOpen,
  onEdit,
  onDelete
}: {
  card: PlanCard
  column: ColumnSpec
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const footer =
    card.waitsFor.length > 0
      ? t('planner.planBoard.waitsFor', 'Waits for {{value0}}', {
          value0: card.waitsFor.join(', ')
        })
      : card.needsYou > 0
        ? t('planner.planBoard.needsYou', 'Needs you: {{value0}}', { value0: card.needsYou })
        : card.column === 'done'
          ? t('planner.planBoard.finished', 'Finished')
          : card.nextStep
            ? t('planner.planBoard.nextStep', 'Next: {{value0}}', { value0: card.nextStep })
            : null
  return (
    <li className="relative">
      <TaskCardMenu ticket={card.ticket} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete}>
        <button
          type="button"
          onClick={onOpen}
          aria-label={t('planner.planBoard.openTask', 'Open task {{value0}}', { value0: card.id })}
          className={cn(
            'flex w-full flex-col gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-2 text-left text-xs outline-none transition-colors hover:border-input hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/50',
            card.waitsFor.length > 0 && 'border-l-[3px] border-l-muted-foreground',
            card.ticket && 'pb-10'
          )}
        >
          <span className="flex items-center gap-1.5 font-medium text-foreground">
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', column.dotClass)} />
            <span className="min-w-0 break-words font-mono">{card.id}</span>
          </span>
          {card.request ? (
            <span className="line-clamp-3 break-words text-muted-foreground" title={card.request}>
              {card.request}
            </span>
          ) : null}
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="max-w-full truncate font-mono text-2xs text-muted-foreground">
              {card.workflow ?? t('planner.board.manual', 'manual')}
            </span>
            <PlannerProjectBadge project={card.project} compact />
          </span>
          <span className="flex items-center gap-2">
            <progress
              className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-muted [&::-moz-progress-bar]:bg-status-success [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-status-success"
              value={card.done}
              max={Math.max(card.total, 1)}
              aria-label={t('planner.board.progress', 'Steps finished')}
            />
            <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">
              {card.done}/{card.total}
            </span>
          </span>
          {footer ? (
            <span className="truncate text-2xs text-muted-foreground">{footer}</span>
          ) : null}
        </button>
      </TaskCardMenu>
      {/* Beside the card's button, not in it: a button cannot hold another. */}
      {card.ticket ? (
        <TicketKey
          ticket={card.ticket}
          className="absolute bottom-2 left-2.5 max-w-[calc(100%-1.25rem)]"
        />
      ) : null}
    </li>
  )
}
