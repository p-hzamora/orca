import { useEffect } from 'react'

const typing = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

/** Ctrl or Cmd with Z undoes, with Y or Shift+Z redoes; off while typing or while `off`. */
export function useUndoShortcuts(undo: () => void, redo: () => void, off: boolean): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || typing(e.target) || off) {
        return
      }
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        undo()
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        redo()
      } else {
        return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, off])
}
