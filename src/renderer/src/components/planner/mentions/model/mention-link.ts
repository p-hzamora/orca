import { toast } from 'sonner'
import type { LinkActionRequest } from '@/components/link-actions/link-action-request'
import { floatingWorkspaceUnavailableReason } from '@/components/floating-terminal/workspace/floating-workspace-availability'
import { revealFloatingWorkspacePanel } from '@/components/floating-terminal/workspace/floating-workspace-panel-reveal'
import { translate } from '@/i18n/i18n'
import { appStoreActions } from '@/store/actions'
import { useAppStore } from '@/store/index'
import { detectLanguage } from '../../../../../../shared/editor-language/editor-language-detect'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../../../../shared/workspace/identity/floating-workspace-id'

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

/**
 * The link popover a clicked mention opens, the same one terminal and chat file links use: the
 * path with its copy button, then Open file (Ctrl or Cmd + click) and Open containing folder.
 */
export function mentionLinkRequest(
  path: string,
  at: { top: number; left: number },
  restoreFocus: () => void
): LinkActionRequest {
  return {
    anchorX: at.left,
    anchorY: at.top,
    destination: path,
    kind: 'file',
    primary: {
      label: translate('planner.mentions.openFile', 'Open file'),
      run: () => openMentionFile(path)
    },
    secondaryActions: [
      {
        label: translate('planner.mentions.openFolder', 'Open containing folder'),
        run: () => void window.api.shell.openInFileManager(path, LOCAL_EXECUTION_HOST_ID)
      }
    ],
    restoreFocus
  }
}
