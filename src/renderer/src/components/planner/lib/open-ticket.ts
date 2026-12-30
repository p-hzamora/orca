import type { TaskTicket } from '#shared/planner/planner-types'
import { openOwnedHttpLink } from '@/lib/browser/navigation/http-link-routing'

/** Opens the ticket from this computer, where the Planner and its tracker logins are. */
export function openTicket(ticket: TaskTicket): void {
  openOwnedHttpLink(ticket.url, { sourceOwner: { kind: 'local' } })
}
