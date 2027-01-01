import { ArrowUpRight, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { openTicket } from '../lib/open-ticket'
import type { TaskTicket } from '#shared/planner/planner-types'

/** A task's right-click menu on the plan, around the button that opens the task. */
export function TaskCardMenu({
  ticket,
  onOpen,
  onEdit,
  onDelete,
  children
}: {
  ticket: TaskTicket | undefined
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
  children: React.ReactElement
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={onOpen}>
          <ArrowUpRight />
          {t('planner.planBoard.openTaskItem', 'Open task')}
        </ContextMenuItem>
        <ContextMenuItem onSelect={onEdit}>
          <Pencil />
          {t('planner.planBoard.editTaskItem', 'Edit task...')}
        </ContextMenuItem>
        {ticket ? (
          <ContextMenuItem onSelect={() => openTicket(ticket)}>
            <ExternalLink />
            {t('planner.ticket.open', 'Open ticket {{value0}}', { value0: ticket.key })}
          </ContextMenuItem>
        ) : null}
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          {t('planner.planBoard.deleteTaskItem', 'Delete task...')}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
