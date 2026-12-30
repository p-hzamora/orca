import { Github, Gitlab } from 'lucide-react'
import type { TaskTicket } from '#shared/planner/planner-types'
import { JiraIcon } from '@/components/icons/JiraIcon'
import { LinearIcon } from '@/components/icons/LinearIcon'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { openTicket } from '../lib/open-ticket'

const ICONS = { jira: JiraIcon, linear: LinearIcon, github: Github, gitlab: Gitlab }

export function TicketIcon({
  provider,
  className
}: {
  provider: TaskTicket['provider']
  className?: string
}): React.JSX.Element {
  const Icon = ICONS[provider]
  return <Icon className={cn('size-3 shrink-0', className)} />
}

/** The key of a task's ticket; pressing it opens the ticket. */
export function TicketKey({
  ticket,
  className
}: {
  ticket: TaskTicket
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className={cn('min-w-0 shrink', className)}
          aria-label={t('planner.ticket.open', 'Open ticket {{value0}}', { value0: ticket.key })}
          onClick={() => openTicket(ticket)}
        >
          <TicketIcon provider={ticket.provider} />
          <span className="min-w-0 truncate font-mono">{ticket.key}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{ticket.title || ticket.url}</TooltipContent>
    </Tooltip>
  )
}
