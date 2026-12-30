import { ArrowUpRight, Pencil } from 'lucide-react'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'

/** A task's right-click menu on the plan, around the button that opens the task. */
export function TaskCardMenu({
  onOpen,
  onEdit,
  children
}: {
  onOpen: () => void
  onEdit: () => void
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
      </ContextMenuContent>
    </ContextMenu>
  )
}
