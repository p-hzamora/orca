import { Check, Copy, ExternalLink, FileText, FolderOpen } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { floatingWorkspaceUnavailableReason } from '@/components/floating-terminal/workspace/floating-workspace-availability'
import { revealFloatingWorkspacePanel } from '@/components/floating-terminal/workspace/floating-workspace-panel-reveal'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store/index'
import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { CatalogItem } from '../../../../../shared/planner/planner-types'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../shared/workspace/identity/floating-workspace-id'

export type MentionMenuTarget = {
  item: CatalogItem & { path: string }
  /** Viewport box of the mention's first character, where the menu hangs. */
  at: { top: number; left: number; height: number }
}

/**
 * Opens a skill or agent file in Orca's editor, in the floating workspace as the keybindings file
 * does, so the planner page and its unsaved edits stay where they are.
 */
export function openMentionFile(path: string): void {
  const unavailable = floatingWorkspaceUnavailableReason()
  if (unavailable) {
    toast.info(unavailable)
    return
  }
  const parts = path.split(/[\\/]/)
  appStoreActions.openFile(
    {
      filePath: path,
      relativePath: parts.slice(-2).join('/'),
      worktreeId: FLOATING_TERMINAL_WORKTREE_ID,
      language: detectLanguage(path),
      mode: 'edit',
      runtimeEnvironmentId: null
    },
    { preview: false, suppressActiveRuntimeFallback: true }
  )
  const reveal = (): void => {
    requestAnimationFrame(() => revealFloatingWorkspacePanel(useAppStore.getState()))
  }
  if (useAppStore.getState().settings?.floatingTerminalEnabled === true) {
    reveal()
    return
  }
  void appStoreActions.updateSettings({ floatingTerminalEnabled: true }).then(reveal)
}

function openWithDefaultApp(path: string): void {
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
  const [copied, setCopied] = useState(false)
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
  const copy = (): void => {
    void navigator.clipboard.writeText(path).then(() => setCopied(true))
  }
  const rowClass =
    'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent focus-visible:bg-accent focus-visible:outline-none'
  return (
    <Popover
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false)
          onClose()
        }
      }}
    >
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
        <div className="flex items-start gap-1 border-b border-border pt-0.5 pb-1.5 pl-2">
          <span className="min-w-0 flex-1 py-1 font-mono text-2xs break-all text-muted-foreground">
            {path}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('planner.mentions.copyPath', 'Copy path')}
            title={t('planner.mentions.copyPath', 'Copy path')}
            onClick={copy}
          >
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          </Button>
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
            onClick={() => run(() => openWithDefaultApp(path))}
          >
            <ExternalLink aria-hidden className="size-3.5 text-muted-foreground" />
            {t('planner.mentions.openDefaultApp', 'Open with default app')}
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
        </div>
      </PopoverContent>
    </Popover>
  )
}
