/** Marks the ticket search, whose Escape closes the search and not the dialog around it. */
export const TICKET_SEARCH_ATTRIBUTE = 'data-planner-ticket-search'

export function keepDialogOnSearchEscape(event: KeyboardEvent): void {
  if (event.target instanceof Element && event.target.closest(`[${TICKET_SEARCH_ATTRIBUTE}]`)) {
    event.preventDefault()
  }
}
