import type { TaskTicket } from '#shared/planner/planner-types'
import type { RowEntry } from '@/lib/workspace/creation/smart-workspace-name-field-model'

/** The ticket a search result stands for; null for a review, a branch or any other result. */
export function ticketFromRow(row: RowEntry): TaskTicket | null {
  switch (row.kind) {
    case 'jira': {
      const { key, url, title, siteId } = row.issue
      return { provider: 'jira', key, url, title, account: siteId ?? '' }
    }
    case 'linear': {
      const { identifier, url, title, workspaceId } = row.issue
      return { provider: 'linear', key: identifier, url, title, account: workspaceId ?? '' }
    }
    case 'github':
    case 'gitlab': {
      const { type, number, url, title } = row.item
      return type === 'issue'
        ? { provider: row.kind, key: `#${number}`, url, title, account: '' }
        : null
    }
    case 'branch':
    case 'create-branch':
    case 'jira-account':
    case 'use-name':
      return null
  }
}

/** A free task ID named after the ticket: PROJ-42 gives proj-42, #17 gives issue-17. */
export function taskIdFor(ticket: TaskTicket, taken: readonly string[]): string {
  const base = ticket.key
    .toLowerCase()
    .replace(/^#/, 'issue-')
    .replace(/[^a-z0-9._-]+/g, '-')
    .slice(0, 60)
  let id = base
  for (let n = 2; taken.includes(id); n++) {
    id = `${base}-${n}`
  }
  return id
}
