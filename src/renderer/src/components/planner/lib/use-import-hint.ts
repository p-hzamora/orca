import { useEffect, useState } from 'react'

/** Whether to suggest importing older plans into this store; a dismissal is kept per store. */
export function useImportHint(
  storePath: string | null,
  ready: boolean
): { showHint: boolean; dismissHint: () => void; setImported: (imported: boolean) => void } {
  const [dismissed, setDismissed] = useState<string[] | undefined>(undefined)
  const [imported, setImported] = useState(false)
  useEffect(() => {
    let live = true
    window.api.planner.settings
      .get()
      .then((settings) => live && setDismissed(settings.importDismissed))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [storePath])

  const dismissHint = (): void => {
    if (storePath === null) {
      return
    }
    const next = [...(dismissed ?? []), storePath]
    setDismissed(next)
    window.api.planner.settings.set({ importDismissed: next }).catch(() => undefined)
  }
  const showHint =
    ready &&
    dismissed !== undefined &&
    storePath !== null &&
    !imported &&
    !dismissed.includes(storePath)

  return { showHint, dismissHint, setImported }
}
