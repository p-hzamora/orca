import { useEffect, useState } from 'react'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { hasVisibleOverlay } from '@/lib/overlay-interaction/visible-overlay'
import { useAppStore } from '@/store/index'
import type { PlanBoardMode } from './PlanBoard'

// Outlives the view, so coming back from a task returns to where it was opened.
let lastMode: PlanBoardMode = 'board'

/** Board or graph; Ctrl+G (Cmd+G on a Mac) switches between them. */
export function usePlanBoardMode(): [PlanBoardMode, (mode: PlanBoardMode) => void] {
  const [mode, setMode] = useState<PlanBoardMode>(() => lastMode)
  useEffect(() => {
    lastMode = mode
  }, [mode])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const mod = navigator.userAgent.includes('Mac') ? event.metaKey : event.ctrlKey
      if (!mod || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'g') {
        return
      }
      // Terminals and editors keep their own Ctrl+G, as do open dialogs and menus.
      const elsewhere =
        event.target instanceof Element &&
        event.target.closest('[data-terminal-tab-id], .monaco-editor, [data-right-sidebar-open]')
      if (event.defaultPrevented || event.repeat || event.isComposing || elsewhere) {
        return
      }
      if (useAppStore.getState().activeModal !== 'none' || hasVisibleOverlay()) {
        return
      }
      event.preventDefault()
      setMode((shown) => (shown === 'graph' ? 'board' : 'graph'))
    }
    addAppKeyListener('keydown', onKeyDown)
    return () => removeAppKeyListener('keydown', onKeyDown)
  }, [])
  return [mode, setMode]
}
