import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { TaskTicket } from '#shared/planner/planner-types'
import type { Repo } from '#shared/repository/repo-types'
import type { TaskProvider } from '#shared/work-items/task-providers'
import {
  normalizeTaskSourceContext,
  type TaskSourceContext
} from '#shared/work-items/task-source-context'
import { getJiraSourceStatusMessage } from '@/components/new-workspace/source-search/jira-source-status-message'
import { SmartWorkspaceSourceResultList } from '@/components/new-workspace/source-search/SmartWorkspaceSourceResultList'
import { SmartWorkspaceSourceTabs } from '@/components/new-workspace/source-search/SmartWorkspaceSourceTabs'
import { useWorkItemSourceSearch } from '@/components/new-workspace/source-search/use-work-item-source-search'
import { Button } from '@/components/ui/button'
import { Command, CommandInput } from '@/components/ui/command'
import { useTranslate } from '@/i18n/use-translate'
import type { RowEntry } from '@/lib/workspace/creation/smart-workspace-name-field-model'
import { getWorkspaceAttachmentSourceContext } from '@/lib/workspace/references/workspace-attachment-source-result'
import { TICKET_SEARCH_ATTRIBUTE } from './ticket-search-escape'
import { ticketFromRow } from './ticket-from-row'

// The first connected one opens; a ticket tracker comes before the code host's issues.
const PROVIDERS: readonly TaskProvider[] = ['jira', 'linear', 'github', 'gitlab']

function sourceContext(provider: TaskProvider, repo: Repo | undefined): TaskSourceContext | null {
  // Jira and Linear are searched by login, so they work for a plan without a project.
  return (
    getWorkspaceAttachmentSourceContext(provider, repo, undefined) ??
    normalizeTaskSourceContext({ provider, projectId: 'planner' })
  )
}

/** Finds a ticket in the trackers connected to Orca, by text, key or pasted link. */
export function TicketSearch({
  repo,
  onPick,
  onClose
}: {
  repo: Repo | undefined
  onPick: (ticket: TaskTicket) => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState(false)
  const contexts = useMemo(
    () => ({
      github: repo ? sourceContext('github', repo) : null,
      gitlab: repo ? sourceContext('gitlab', repo) : null,
      linear: sourceContext('linear', repo),
      jira: sourceContext('jira', repo)
    }),
    [repo]
  )
  const repos = useMemo(() => (repo ? [repo] : []), [repo])
  const search = useWorkItemSourceSearch({
    repos,
    repoId: repo?.id ?? '',
    value: query,
    branchesEnabled: false,
    repoBackedSourcesDisabled: !repo,
    githubItemType: 'issue',
    githubSourceContext: contexts.github,
    gitlabSourceContext: contexts.gitlab,
    linearSourceContext: contexts.linear,
    jiraSourceContext: contexts.jira
  })
  const { mode, setMode, availableModes, jiraSource, jiraConnection } = search
  const modes = availableModes.filter(({ id }) => PROVIDERS.some((provider) => provider === id))
  const preferred = PROVIDERS.find((provider) => modes.some(({ id }) => id === provider))
  useEffect(() => {
    // Trackers connect one by one, so the choice settles once the last status arrives.
    if (!picked && preferred && mode !== preferred) {
      setMode(preferred)
    }
  }, [picked, preferred, mode, setMode])

  const results = search.isQueryStale
    ? []
    : search.searchResultRows.filter((row) => row.kind === 'jira-account' || ticketFromRow(row))
  const select = (row: RowEntry): void => {
    if (row.kind === 'jira-account') {
      search.selectJiraAccount(row.site.id)
      return
    }
    const ticket = ticketFromRow(row)
    if (ticket) {
      onPick(ticket)
    }
  }
  const jiraMissing =
    jiraConnection.loaded && !jiraConnection.failed && !jiraConnection.status?.connected
  return (
    <div className="rounded-md border border-border p-2">
      {' '}
      <Command
        label={t('planner.ticket.search', 'Search tickets')}
        shouldFilter={false}
        {...{ [TICKET_SEARCH_ATTRIBUTE]: '' }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onClose()
          }
        }}
        surface="inline"
        className="min-h-0"
      >
        <div className="flex min-h-0 flex-col gap-2">
          {' '}
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              {modes.length > 0 ? (
                <SmartWorkspaceSourceTabs
                  model={{ mode, availableModes: modes }}
                  inputRef={inputRef}
                  onModeChange={(next) => {
                    setPicked(true)
                    setMode(next)
                    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }))
                  }}
                />
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('planner.ticket.closeSearch', 'Close ticket search')}
              onClick={onClose}
            >
              <X aria-hidden />
            </Button>
          </div>
          <label htmlFor={inputId} className="sr-only">
            {t('planner.ticket.search', 'Search tickets')}
          </label>
          <CommandInput
            ref={inputRef}
            id={inputId}
            autoFocus
            value={query}
            variant="framed"
            placeholder={t('planner.ticket.placeholder', 'Search by text or key, or paste a link')}
            onValueChange={setQuery}
          />
          {query.trim() ? (
            <div className="flex max-h-56 min-h-0 flex-col overflow-hidden">
              <SmartWorkspaceSourceResultList
                focusBehavior="page"
                returnFocusRef={inputRef}
                model={{
                  ...search,
                  // GitLab's merge request filters say nothing about issues.
                  mode: mode === 'gitlab' ? 'smart' : mode,
                  typedTextActionRow: null,
                  searchResultRows: results
                }}
                onSelect={select}
                emptyHint={t(
                  'planner.ticket.noResults',
                  'No matching tickets. Try a title, a key or a link.'
                )}
              />
            </div>
          ) : null}
          <p role="status" className="text-xs text-muted-foreground empty:hidden">
            {jiraSource.intent
              ? getJiraSourceStatusMessage(jiraSource, t)
              : jiraMissing
                ? t('planner.ticket.connectJira', 'To search Jira, connect it in Settings.')
                : null}
          </p>
        </div>
      </Command>
    </div>
  )
}
