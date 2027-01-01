import { appLayoutStore, useSavedLayout, type SavedLayout } from '../layout-store'
import type { CurrentLayout } from '../layout-store/use-saved-layout'

/** Binds the editor to the one saved-layout store, so call sites stay small. */
export function useLayoutPersistence(args: {
  workflowId: string | null
  current: CurrentLayout
  onLoaded: (saved: SavedLayout | null) => void
}): { status: 'loading' | 'ready'; initial: SavedLayout | null } {
  return useSavedLayout({ ...args, store: appLayoutStore })
}
