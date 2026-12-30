import { useRef, useState } from 'react'
import { errorMessage } from '#shared/errors/error-message'
import type { TaskTicket } from '#shared/planner/planner-types'
import type { Repo } from '#shared/repository/repo-types'
import { joinTicketRequest, splitTicketRequest } from '#shared/planner/request-ticket'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { readTicket } from '../../lib/read-ticket'

export type TicketRead =
  | { phase: 'idle' }
  | { phase: 'reading'; key: string }
  | { phase: 'failed'; ticket: TaskTicket; message: string }

type Draft = { ticket: TaskTicket | null; ticketText: string | null; notes: string }

export type TicketDraft = {
  ticket: TaskTicket | null
  ticketText: string | null
  notes: string
  read: TicketRead
  /** The whole request: the ticket's text, then the notes. */
  request: string
  setNotes: (notes: string) => void
  /** Reads the ticket again, or for the first time; the current text stays when that fails. */
  load: (ticket: TaskTicket) => void
  remove: () => void
}

/** The request being written, with the ticket it comes from kept apart from the person's notes. */
export function useTicketDraft(
  initial: { ticket: TaskTicket | null; request: string },
  repo: Repo | undefined
): TicketDraft {
  const [draft, setDraft] = useState<Draft>(() => ({
    ticket: initial.ticket,
    ...(initial.ticket
      ? splitTicketRequest(initial.request)
      : { ticketText: null, notes: initial.request })
  }))
  const [read, setRead] = useState<TicketRead>({ phase: 'idle' })
  // A reply for a ticket that a newer pick or a removal superseded is dropped.
  const generation = useRef(0)

  const load = async (ticket: TaskTicket): Promise<void> => {
    const mine = ++generation.current
    setRead({ phase: 'reading', key: ticket.key })
    try {
      const { ticket: current, text } = await readTicket(ticket, repo)
      if (mine === generation.current) {
        setDraft(({ notes }) => ({ ticket: current, ticketText: text, notes }))
        setRead({ phase: 'idle' })
      }
    } catch (error) {
      if (mine === generation.current) {
        setRead({
          phase: 'failed',
          ticket,
          message: extractIpcErrorMessage(error, errorMessage(error))
        })
      }
    }
  }

  return {
    ...draft,
    read,
    request: draft.ticket ? joinTicketRequest(draft.ticket.key, draft) : draft.notes,
    setNotes: (notes) => setDraft((current) => ({ ...current, notes })),
    load: (ticket) => void load(ticket),
    remove: () => {
      generation.current += 1
      setRead({ phase: 'idle' })
      setDraft(({ notes }) => ({ ticket: null, ticketText: null, notes }))
    }
  }
}
