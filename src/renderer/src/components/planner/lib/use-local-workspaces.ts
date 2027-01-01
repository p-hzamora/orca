import { useMemo } from 'react'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '#shared/execution-host/execution-host'
import {
  getFolderWorkspaceWorktree,
  getFolderWorkspaceWorktreeHostId
} from '#shared/folder-workspaces/folder-workspace-worktree'
import { isThreadHomeWorktree } from '#shared/folder-workspaces/thread-home-worktree'
import type { Worktree } from '#shared/worktree/types'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'

export type LocalWorkspace = {
  id: string
  name: string
  path: string
  /** The project it belongs to; empty for a folder workspace. */
  project: string
  /** Folders a task's project may name to run here: its own, its repository's and that one's other worktrees. */
  projectPaths: readonly string[]
}

/** The Planner runs on this computer only, so only its workspaces can hold a plan. */
export function canHoldPlan(worktree: Worktree): boolean {
  return (
    (!worktree.hostId || worktree.hostId === LOCAL_EXECUTION_HOST_ID) &&
    !isThreadHomeWorktree(worktree)
  )
}

/** The git worktrees and folder workspaces of this computer that can hold a plan. */
export function useLocalWorkspaces(): readonly LocalWorkspace[] {
  const worktrees = useAllWorktrees()
  const folders = useAppStoreKey('folderWorkspaces')
  const repos = useAppStoreKey('repos')
  return useMemo(() => {
    const local = repos.filter((r) => getRepoExecutionHostId(r) === LOCAL_EXECUTION_HOST_ID)
    const inRepos = local.flatMap((repo) => {
      const own = worktrees.filter((w) => w.repoId === repo.id && canHoldPlan(w) && !w.isArchived)
      const projectPaths = [repo.path, ...own.map((w) => w.path)]
      return own.map((w) => ({
        id: w.id,
        name: w.displayName,
        path: w.path,
        project: repo.displayName,
        projectPaths
      }))
    })
    const inFolders = (folders ?? [])
      .filter((f) => getFolderWorkspaceWorktreeHostId(f) === LOCAL_EXECUTION_HOST_ID)
      .map((f) => getFolderWorkspaceWorktree(f))
      .filter((w) => canHoldPlan(w) && !w.isArchived)
      .map((w) => ({
        id: w.id,
        name: w.displayName,
        path: w.path,
        project: '',
        projectPaths: [w.path]
      }))
    return [...inRepos, ...inFolders]
  }, [worktrees, folders, repos])
}

/** A binding names its workspace by ID, or by path when made in a terminal. */
export function findWorkspace(
  workspaces: readonly LocalWorkspace[],
  bound: string
): LocalWorkspace | undefined {
  return workspaces.find((w) => w.id === bound || w.path === bound)
}
