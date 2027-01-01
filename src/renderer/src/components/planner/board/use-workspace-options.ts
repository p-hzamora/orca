import { useTranslate } from '@/i18n/use-translate'
import { usePlanBindings } from '../lib/plan-bindings'
import { useLocalWorkspaces, type LocalWorkspace } from '../lib/use-local-workspaces'

export type WorkspaceOption = {
  value: string
  label: string
  detail: string
  keywords: string[]
}

/** The workspaces a plan can take, each with its project and the plan it has now. */
export function useWorkspaceOptions(planId: string | null): {
  workspaces: readonly LocalWorkspace[]
  options: WorkspaceOption[]
} {
  const t = useTranslate()
  const bindings = usePlanBindings()
  const workspaces = useLocalWorkspaces()
  const options = workspaces.map((w) => {
    const other = bindings.find(
      (b) => b.plan !== planId && (b.worktree === w.id || b.worktree === w.path)
    )
    const plan = other ? t('planner.workspace.hasPlan', 'plan {{plan}}', { plan: other.plan }) : ''
    return {
      value: w.id,
      label: w.name,
      detail: [w.project, plan].filter((part) => part !== '').join(' · '),
      keywords: [w.path, w.project]
    }
  })
  return { workspaces, options }
}
