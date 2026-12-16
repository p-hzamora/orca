import { useEffect, type RefObject } from 'react'
import { shouldAllowComposerEnterSubmitTarget } from '@/lib/workspace/creation/new-workspace-enter-guard'
import { isScreenSubmitShortcut } from '@/lib/keyboard/screen-submit-shortcut'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'

/** Submits the composer on the screen submit chord, unless a nested dialog owns input. */
export function useComposerSubmitShortcut(input: {
  composerRef: RefObject<HTMLDivElement | null>
  createDisabled: boolean
  nestedDialogOpen: boolean
  onSubmit: () => Promise<void>
}): void {
  const { composerRef, createDisabled, nestedDialogOpen, onSubmit } = input
  useEffect(() => {
    if (nestedDialogOpen) {
      // Nested dialogs own input; never submit the underlying composer through this capture handler.
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      // Creation uses the screen submit chord, outside configurable app commands.
      if (
        !isScreenSubmitShortcut(event) ||
        !(event.target instanceof HTMLElement) ||
        !shouldAllowComposerEnterSubmitTarget(event.target, composerRef.current) ||
        createDisabled ||
        composerRef.current?.hasAttribute('data-sparse-preset-editing')
      ) {
        return
      }
      event.preventDefault()
      void onSubmit()
    }
    addAppKeyListener('keydown', onKeyDown)
    return () => removeAppKeyListener('keydown', onKeyDown)
  }, [composerRef, createDisabled, onSubmit, nestedDialogOpen])
}
