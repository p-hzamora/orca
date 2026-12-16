import { Copy, FileText, FolderOpen } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { CatalogItem } from '../../../../../shared/planner/planner-types'

export type MentionMenuTarget = {
  item: CatalogItem & { path: string }
  /** Viewport box of the mention's first character, where the menu hangs. */
  at: { top: number; left: number; height: number }
}

/** Opens a skill or agent file in this computer's default app; the planner reads only local catalogues. */
export function openMentionFile(path: string): void {
  void window.api.shell.openFilePath(path, LOCAL_EXECUTION_HOST_ID).then((opened) => {
    if (!opened) {
      toast.error(
        translate('planner.mentions.openFailed', 'Could not open {{value0}}', { value0: path })
      )
    }
  })
}

const MOD_KEY = navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl'

/** The menu a clicked mention opens: its file's path, and ways to open it. */
export function MentionFileMenu({
  target,
  onClose
}: {
  target: MentionMenuTarget | null
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const anchor = useMemo(
    () => ({
      current: {
        getBoundingClientRect: (): DOMRect =>
          new DOMRect(target?.at.left ?? 0, target?.at.top ?? 0, 1, target?.at.height ?? 0)
      }
    }),
    [target]
  )
  const run = (action: () => void): void => {
    action()
    onClose()
  }
  const path = target?.item.path ?? ''
  const rowClass =
    'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'
  return (
    <Popover open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        align="start"
        side="bottom"
        tone="menu"
        className="w-80 max-w-[90vw]"
        // Why: the textarea keeps focus so typing goes on; the menu closes on the next keystroke.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        <div className="border-b border-border px-2 pt-1 pb-2">
          <div className="font-mono text-2xs break-all text-muted-foreground">{path}</div>
          {target?.item.description ? (
            <div className="mt-1 line-clamp-3 text-2xs text-muted-foreground">
              {target.item.description}
            </div>
          ) : null}
        </div>
        <div role="menu" className="p-1">
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            onClick={() => run(() => openMentionFile(path))}
          >
            <FileText aria-hidden className="size-3.5 text-muted-foreground" />
            {t('planner.mentions.openFile', 'Open file')}
            <ShortcutKeyCombo keys={[MOD_KEY, 'Click']} size="compact" className="ml-auto" />
          </button>
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            onClick={() =>
              run(() => void window.api.shell.openInFileManager(path, LOCAL_EXECUTION_HOST_ID))
            }
          >
            <FolderOpen aria-hidden className="size-3.5 text-muted-foreground" />
            {t('planner.mentions.openFolder', 'Open containing folder')}
          </button>
          <button
            type="button"
            role="menuitem"
            className={rowClass}
            onClick={() => run(() => void navigator.clipboard.writeText(path))}
          >
            <Copy aria-hidden className="size-3.5 text-muted-foreground" />
            {t('planner.mentions.copyPath', 'Copy path')}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
