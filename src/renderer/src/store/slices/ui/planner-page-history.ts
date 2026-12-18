import type { AppState } from '../../types'
import { isLiveEntry, type WorktreeNavHistoryEntry } from './workspace-navigation-history'

function isPlannerEntry(entry: WorktreeNavHistoryEntry | undefined): boolean {
  return typeof entry === 'object' && entry.kind === 'planner-page'
}

/** Closing the page leaves every planner step behind, so Back does not reopen it. */
export function rewindHistoryIndexPastPlanner(state: AppState): number {
  const index = state.worktreeNavHistoryIndex
  if (!isPlannerEntry(state.worktreeNavHistory[index])) {
    return index
  }
  for (let i = index - 1; i >= 0; i--) {
    const entry = state.worktreeNavHistory[i]
    if (!isPlannerEntry(entry) && isLiveEntry(entry, state)) {
      return i
    }
  }
  return index
}
