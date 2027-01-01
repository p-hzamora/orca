/** Reads a ticket's current text from its tracker, on this computer: the Planner runs nowhere else. */
import type { Repo } from '#shared/repository/repo-types'
import type { TaskTicket } from '#shared/planner/planner-types'
import { parseGitHubIssueOrPRLink } from '#shared/github/repositories/links'
import { parseGitLabIssueOrMRLink } from '#shared/new-workspace/gitlab-links'
import {
  buildTaskSourceContextFromRepo,
  type TaskSourceContext
} from '#shared/work-items/task-source-context'
import { translate } from '@/i18n/i18n'
import { lookupGitHubWorkItemDetailsForSource } from '@/lib/work-items/github/github-work-item-source-lookup'
import { jiraGetIssueForTarget } from '@/runtime/jira/runtime-jira-detail-client'
import { linearGetIssueForTarget } from '@/runtime/linear/runtime-linear-issue-client'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'

export type TicketContent = { ticket: TaskTicket; text: string }

const LOCAL = { kind: 'local' } as const
// Tracker images need the tracker's login, so an agent could not open them.
const PRIVATE_IMAGE = /!\[([^\]]*)\]\((?!https?:)[^)]*\)/g

function notFound(key: string): Error {
  return new Error(
    translate(
      'planner.ticket.notFound',
      'Could not read {{value0}}. Check that it exists and that its tracker is connected.',
      { value0: key }
    )
  )
}

function content(
  ticket: TaskTicket,
  fields: readonly (readonly [name: string, value: string | undefined])[],
  description: string | undefined
): TicketContent {
  const details = [['Title', ticket.title] as const, ['URL', ticket.url] as const, ...fields]
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}: ${value}`)
  const body = (description ?? '').replace(PRIVATE_IMAGE, '[image in the ticket: $1]').trim()
  return {
    ticket,
    text: [...details, '', body === '' ? '(The ticket has no description.)' : body].join('\n')
  }
}

async function readJira(ticket: TaskTicket): Promise<TicketContent> {
  const issue = await jiraGetIssueForTarget(LOCAL, ticket.key, ticket.account || null)
  if (!issue) {
    throw notFound(ticket.key)
  }
  return content(
    { ...ticket, title: issue.title, url: issue.url, account: issue.siteId ?? ticket.account },
    [
      ['Type', issue.issueType.name],
      ['Priority', issue.priority?.name],
      ['Labels', issue.labels.join(', ')],
      ['Parent', issue.parent ? `${issue.parent.key} ${issue.parent.title}` : undefined]
    ],
    issue.description
  )
}

async function readLinear(ticket: TaskTicket): Promise<TicketContent> {
  const issue = await linearGetIssueForTarget(LOCAL, ticket.key, ticket.account || null)
  if (!issue) {
    throw notFound(ticket.key)
  }
  return content(
    {
      ...ticket,
      title: issue.title,
      url: issue.url,
      account: issue.workspaceId ?? ticket.account
    },
    [
      ['Project', issue.project?.name],
      ['Labels', issue.labels.join(', ')]
    ],
    issue.description
  )
}

function sourceOf(provider: 'github' | 'gitlab', repo: Repo): TaskSourceContext | null {
  return buildTaskSourceContextFromRepo({ provider, projectId: repo.id, repo })
}

async function readGitHub(ticket: TaskTicket, repo: Repo): Promise<TicketContent> {
  const link = parseGitHubIssueOrPRLink(ticket.url)
  const details = link
    ? await lookupGitHubWorkItemDetailsForSource({
        repoPath: repo.path,
        repoId: repo.id,
        number: link.number,
        type: 'issue',
        ownerRepo: link.slug,
        sourceContext: sourceOf('github', repo)
      })
    : null
  if (!details || details.bodyUnavailable) {
    throw notFound(ticket.key)
  }
  return content(
    { ...ticket, title: details.item.title, url: details.item.url },
    [['Labels', details.item.labels.join(', ')]],
    details.body
  )
}

async function readGitLab(ticket: TaskTicket, repo: Repo): Promise<TicketContent> {
  const link = parseGitLabIssueOrMRLink(ticket.url)
  const details = link
    ? await gitLabApiFor({
        repoPath: repo.path,
        repoId: repo.id,
        sourceContext: sourceOf('gitlab', repo)
      }).workItemDetails({
        repoPath: repo.path,
        repoId: repo.id,
        iid: link.number,
        type: 'issue',
        projectRef: link.slug
      })
    : null
  if (!details) {
    throw notFound(ticket.key)
  }
  return content(
    { ...ticket, title: details.item.title, url: details.item.url },
    [['Labels', details.item.labels.join(', ')]],
    details.body
  )
}

/** GitHub and GitLab are read through a project folder; throws text a person can act on. */
export async function readTicket(
  ticket: TaskTicket,
  repo: Repo | undefined
): Promise<TicketContent> {
  if (ticket.provider === 'jira') {
    return readJira(ticket)
  }
  if (ticket.provider === 'linear') {
    return readLinear(ticket)
  }
  if (!repo) {
    throw new Error(
      translate(
        'planner.ticket.needsProject',
        'Choose a workspace for the plan first: {{value0}} is read through its project.',
        { value0: ticket.key }
      )
    )
  }
  return ticket.provider === 'github' ? readGitHub(ticket, repo) : readGitLab(ticket, repo)
}
