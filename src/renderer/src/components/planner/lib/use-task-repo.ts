import { useMemo } from 'react'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '#shared/execution-host/execution-host'
import type { Repo } from '#shared/repository/repo-types'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { canHoldPlan } from './use-local-workspaces'

/** The repository on this computer whose folder, or one of its worktrees, is `project`. */
export function useTaskRepo(project: string | null): Repo | undefined {
  const repos = useAppStoreKey('repos')
  const worktrees = useAllWorktrees()
  return useMemo(() => {
    const worktree = worktrees.find((w) => w.path === project && canHoldPlan(w))
    return repos.find(
      (repo) =>
        getRepoExecutionHostId(repo) === LOCAL_EXECUTION_HOST_ID &&
        (repo.path === project || repo.id === worktree?.repoId)
    )
  }, [project, repos, worktrees])
}
