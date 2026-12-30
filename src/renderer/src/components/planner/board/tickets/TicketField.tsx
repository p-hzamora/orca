import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link2, RefreshCw, X } from 'lucide-react'
import type { TaskTicket } from '#shared/planner/planner-types'
import type { Repo } from '#shared/repository/repo-types'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { TicketKey } from '../../ui/TicketKey'
import { TicketSearch } from './TicketSearch'
import type { TicketDraft } from './use-ticket-draft'

function LinkedTicket({
  ticket,
  text,
  busy,
  onRefresh,
  onRemove
}: {
  ticket: TaskTicket
  text: string | null
  busy: boolean
  onRefresh: () => void
  onRemove: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-2">
      <div className="flex items-center gap-2">
        <TicketKey ticket={ticket} className="max-w-40" />
        <span className="min-w-0 flex-1 truncate text-[13px]" title={ticket.title}>
          {ticket.title}
        </span>
        <Button type="button" variant="ghost" size="xs" disabled={busy} onClick={onRefresh}>
          <RefreshCw aria-hidden />
          {t('planner.ticket.refresh', 'Refresh')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={busy}
          aria-label={t('planner.ticket.remove', 'Remove ticket {{value0}}', {
            value0: ticket.key
          })}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      </div>
      {text === null ? null : (
        <div
          role="region"
          tabIndex={0}
          aria-label={t('planner.ticket.text', 'Ticket text')}
          className="max-h-40 scrollbar-sleek overflow-auto rounded-md bg-muted/40 p-2 text-xs break-words whitespace-pre-wrap text-muted-foreground outline-none select-text focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          {text}
        </div>
      )}
    </div>
  )
}

/** The ticket a task comes from: find one, read it again, or remove it. */
export function TicketField({
  draft,
  repo,
  disabled = false,
  onPick
}: {
  draft: TicketDraft
  repo: Repo | undefined
  disabled?: boolean
  /** Runs instead of `draft.load`, for a form that also fills other fields. */
  onPick?: (ticket: TaskTicket) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [searching, setSearching] = useState(false)
  const linkRef = useRef<HTMLButtonElement>(null)
  const { ticket, ticketText, read, load, remove } = draft
  const pick = onPick ?? load
  const busy = disabled || read.phase === 'reading'
  return (
    <div
      role="group"
      aria-label={t('planner.ticket.label', 'Ticket')}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <span className="text-sm leading-none font-medium select-none">
        {t('planner.ticket.label', 'Ticket')}
      </span>
      {ticket ? (
        <LinkedTicket
          ticket={ticket}
          text={ticketText}
          busy={busy}
          onRefresh={() => load(ticket)}
          onRemove={remove}
        />
      ) : searching ? (
        <TicketSearch
          repo={repo}
          onClose={() => {
            flushSync(() => setSearching(false))
            linkRef.current?.focus()
          }}
          onPick={(next) => {
            setSearching(false)
            pick(next)
          }}
        />
      ) : (
        <Button
          ref={linkRef}
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          disabled={busy}
          onClick={() => setSearching(true)}
        >
          <Link2 aria-hidden />
          {t('planner.ticket.link', 'Link a ticket...')}
        </Button>
      )}
      <div role="status" className="text-xs text-muted-foreground empty:hidden">
        {read.phase === 'reading' ? (
          <span className="flex items-center gap-2">
            <LoadingSpinner />
            {t('planner.ticket.reading', 'Reading {{value0}}', { value0: read.key })}
          </span>
        ) : null}
      </div>
      {read.phase === 'failed' ? (
        <p role="alert" className="flex items-center gap-2 text-xs text-destructive">
          {read.message}
          <Button type="button" variant="outline" size="xs" onClick={() => load(read.ticket)}>
            {t('common.retry', 'Retry')}
          </Button>
        </p>
      ) : null}
    </div>
  )
}
