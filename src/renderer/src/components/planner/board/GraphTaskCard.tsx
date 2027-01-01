import { useTranslate } from '@/i18n/use-translate'
import { COLUMNS } from './board'
import { TicketIcon } from '../ui/TicketKey'
import type { PlanCard } from './plan-board'

/** A task's node on the plan graph: its status and how far it is. */
export function GraphTaskCard({ card }: { card: PlanCard }): React.JSX.Element {
  const t = useTranslate()
  const column = COLUMNS.find((c) => c.id === card.column)
  return (
    <span className="flex flex-col gap-2 p-2.5">
      <span className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-xs font-semibold">{card.id}</span>
        {column ? (
          <span className="flex shrink-0 items-center gap-1 text-2xs text-muted-foreground">
            <span aria-hidden className={`size-2 rounded-full ${column.dotClass}`} />
            {t(column.labelKey, column.labelDefault)}
          </span>
        ) : null}
      </span>
      {card.workflow || card.ticket ? (
        <span className="flex min-w-0 items-center justify-between gap-2 font-mono text-2xs text-muted-foreground">
          <span className="truncate">{card.workflow}</span>
          {card.ticket ? (
            <span className="flex min-w-0 shrink-0 items-center gap-1">
              <TicketIcon provider={card.ticket.provider} />
              <span className="max-w-24 truncate">{card.ticket.key}</span>
            </span>
          ) : null}
        </span>
      ) : null}
      {/* One continuous line, so it reads the same for 5 steps or 25. */}
      <span aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
        <span
          className={`block h-full ${column?.dotClass ?? ''}`}
          style={{ width: `${card.total > 0 ? (card.done / card.total) * 100 : 0}%` }}
        />
      </span>
      <span className="truncate text-2xs text-muted-foreground">
        <span className="tabular-nums">
          {card.done}/{card.total}
        </span>
        {card.waitsFor.length > 0
          ? ` · ${t('planner.planBoard.waitsFor', 'Waits for {{value0}}', { value0: card.waitsFor.join(', ') })}`
          : card.nextStep
            ? ` · ${t('planner.planBoard.next', 'Next: {{value0}}', { value0: card.nextStep })}`
            : ''}
      </span>
    </span>
  )
}
