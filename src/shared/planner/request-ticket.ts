/** A linked ticket's text travels in the task request as a marked section, ahead of the person's own notes. */
import type { TaskTicket } from './planner-types'

const INTRO =
  'Deliver what this ticket asks. The text between the marks is copied from the tracker.'
const BEGIN = /^--- BEGIN TICKET .* ---$/
const END = '--- END TICKET ---'
const MARK = /^\\*--- (?:BEGIN|END) TICKET/
const CONTROL_CHARACTERS = /\p{Cc}+/gu

export type TicketRequest = { ticketText: string | null; notes: string }

export function splitTicketRequest(request: string): TicketRequest {
  const lines = request.split('\n')
  if (lines[0] !== INTRO || !BEGIN.test(lines[1] ?? '')) {
    return { ticketText: null, notes: request }
  }
  const end = lines.indexOf(END, 2)
  if (end === -1) {
    return { ticketText: null, notes: request }
  }
  const text = lines.slice(2, end).map((line) => (/^\\+---/.test(line) ? line.slice(1) : line))
  return {
    ticketText: text.join('\n'),
    notes: lines
      .slice(end + 1)
      .join('\n')
      .replace(/^\n+/, '')
  }
}

export function joinTicketRequest(key: string, { ticketText, notes }: TicketRequest): string {
  if (ticketText === null) {
    return notes
  }
  // A line that looks like a mark is escaped, so ticket text can never end its own section.
  const text = ticketText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => (MARK.test(line) || /^\\+---/.test(line) ? `\\${line}` : line))
    .join('\n')
  const section = `${INTRO}\n--- BEGIN TICKET ${key.replace(CONTROL_CHARACTERS, ' ')} ---\n${text}\n${END}`
  return notes.trim() === '' ? section : `${section}\n\n${notes}`
}

/** What a card shows of a request: the ticket's title and the notes instead of the marked section. */
export function requestSummary(request: string, ticket: TaskTicket | undefined): string {
  if (!ticket) {
    return request
  }
  return [ticket.title, splitTicketRequest(request).notes].filter((part) => part !== '').join(' · ')
}

/** The `task create` and `task edit` options that link a ticket; the CLI takes one line per field. */
export function ticketArgs(ticket: TaskTicket): string[] {
  const { provider, key, url, title, account } = ticket
  return Object.entries({ provider, key, url, title, account }).flatMap(([name, value]) => {
    const line = value.replace(CONTROL_CHARACTERS, ' ').trim()
    return line === '' ? [] : ['--ticket', `${name}=${line.slice(0, 2000)}`]
  })
}

export function sameTicket(a: TaskTicket | null, b: TaskTicket | null): boolean {
  if (a === null || b === null) {
    return a === b
  }
  return ticketArgs(a).join('\n') === ticketArgs(b).join('\n')
}
