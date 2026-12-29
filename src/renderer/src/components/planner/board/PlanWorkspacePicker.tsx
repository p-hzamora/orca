import { useEffect, useState } from 'react'
import { SettingsSearchableSelect } from '@/components/settings/form-controls/SettingsSearchableSelect'
import { useTranslate } from '@/i18n/use-translate'
import { attachPlan, detachPlan } from '../lib/plan-attach'
import { refreshPlanBindings, usePlanBindings } from '../lib/plan-bindings'
import { findWorkspace, useLocalWorkspaces } from '../lib/use-local-workspaces'

const NONE = ''

/** The workspace Execute plan runs in; none means the project's repository, as before. */
export function PlanWorkspacePicker({ planId }: { planId: string }): React.JSX.Element {
  const t = useTranslate()
  const bindings = usePlanBindings()
  const workspaces = useLocalWorkspaces()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void refreshPlanBindings()
  }, [planId])

  const bound = bindings.find((b) => b.plan === planId)?.worktree
  const current = bound === undefined ? undefined : findWorkspace(workspaces, bound)
  const value = current?.id ?? bound ?? NONE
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
  const missing =
    bound !== undefined && current === undefined
      ? [
          {
            value: bound,
            label: t('planner.workspace.missing', 'Missing workspace'),
            detail: bound
          }
        ]
      : []

  const choose = async (next: string): Promise<void> => {
    const workspace = workspaces.find((w) => w.id === next)
    setBusy(true)
    if (workspace) {
      await attachPlan(planId, workspace)
    } else if (next === NONE) {
      await detachPlan(planId)
    }
    setBusy(false)
  }

  return (
    <div className="flex items-center">
      <span className="text-xs text-muted-foreground">
        {t('planner.workspace.heading', 'Workspace')}
      </span>
      <SettingsSearchableSelect
        compact
        fitValue
        ariaLabel={t('planner.workspace.label', 'Workspace of the plan')}
        value={value}
        disabled={busy}
        searchPlaceholder={t('planner.workspace.search', 'Search workspaces')}
        groups={[
          {
            key: 'none',
            options: [...missing, { value: NONE, label: t('planner.workspace.none', 'None') }]
          },
          { key: 'workspaces', separated: true, options }
        ]}
        onValueChange={(next) => void choose(next)}
      />
    </div>
  )
}
