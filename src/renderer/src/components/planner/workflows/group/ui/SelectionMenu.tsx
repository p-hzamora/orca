import { Boxes } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { MenuItemBlockedReason } from '@/components/ui/menu-item-blocked-reason'
import { useTranslate } from '@/i18n/use-translate'

export type SelectionMenuAnchor = { x: number; y: number }
export type SelectionMenuProps = {
  /** Viewport point of the right-click; null keeps the menu closed. */
  anchor: SelectionMenuAnchor | null
  disabledReason: string | null
  onGroup: () => void
  onClose: () => void
}

/** The menu a right-click on a picked group of nodes opens, at the pointer. */
export function SelectionMenu({
  anchor,
  disabledReason,
  onGroup,
  onClose
}: SelectionMenuProps): React.JSX.Element {
  const t = useTranslate()
  const label = t('planner.workflows.group.menuItem', 'Group into a new workflow…')
  return (
    <DropdownMenu open={anchor !== null} onOpenChange={(open) => !open && onClose()} modal={false}>
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden
          className="pointer-events-none fixed size-0"
          style={{ left: anchor?.x ?? 0, top: anchor?.y ?? 0 }}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="bottom" className="min-w-52 print:hidden">
        <MenuItemBlockedReason
          reason={disabledReason}
          label={label}
          side="right"
          render={(props) => (
            <DropdownMenuItem {...props} onSelect={onGroup}>
              <Boxes />
              {label}
            </DropdownMenuItem>
          )}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
