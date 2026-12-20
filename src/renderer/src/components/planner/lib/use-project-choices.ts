import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { useShallow } from '@/store/shallow'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { projectLabel } from './project-label'

export type ProjectChoice = {
  /** Absolute path of a local repo or folder workspace. */
  path: string
  label: string
  kind: 'repo' | 'folder'
}

export type ProjectChoices = {
  choices: readonly ProjectChoice[]
  /** Default for new tasks: the active local workspace's project, or null (no project). */
  defaultPath: string | null
}

const NO_CHOICES: ProjectChoices = { choices: [], defaultPath: null }

function isLocal(repo: Repo): boolean {
  const host = repo.executionHostId
  return !repo.connectionId && (!host || host === LOCAL_EXECUTION_HOST_ID)
}

/** Local repos and folder workspaces from the app store; remote hosts are excluded. */
export function useProjectChoices(): ProjectChoices {
  const { repos, activeRepoId } = useAppStoreFields(
    ['repos', 'activeRepoId'],
    useShallow((s) => ({
      repos: s.repos,
      activeRepoId: s.activeRepoId
    }))
  )
  const local = repos.filter(isLocal)
  if (local.length === 0) {
    return NO_CHOICES
  }
  return {
    choices: local.map((repo): ProjectChoice => ({
      path: repo.path,
      label: repo.displayName || projectLabel(repo.path),
      kind: repo.kind === 'folder' ? 'folder' : 'repo'
    })),
    defaultPath: local.find((repo) => repo.id === activeRepoId)?.path ?? null
  }
}
