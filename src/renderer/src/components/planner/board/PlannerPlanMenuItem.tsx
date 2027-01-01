import { Unlink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { HostListSearchField } from '@/components/host-picker/HostListSearchField'
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { PlanSummary } from '#shared/planner/plan-list'
import type { Worktree } from '#shared/worktree/types'
import { planLabel } from './plan-label'
import { usePlans } from './use-plans'
import { attachPlan, detachPlan } from '../lib/plan-attach'
import { refreshPlanBindings, usePlanBindings } from '../lib/plan-bindings'
import { canHoldPlan, findWorkspace, useLocalWorkspaces } from '../lib/use-local-workspaces'
import { PlannerIcon } from '../ui/PlannerIcon'

/** Workspace menu: attach the workspace to a plan, or take it off the one it has. */
export function PlannerPlanMenuItem({
  worktree,
  disabled
}: {
  worktree: Worktree
  disabled: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const enabled = useAppStoreKey('settings', (s) => s?.experimentalPlanner === true)
  if (!enabled || !canHoldPlan(worktree)) {
    return null
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={disabled}>
        <PlannerIcon className="size-3.5" />
        {t('planner.attach.menu', 'Attach to Plan')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-64">
        <PlanChoices worktree={worktree} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

function matches(plan: PlanSummary, query: string): boolean {
  return `${plan.plan_id} ${planLabel(plan)}`.toLowerCase().includes(query.trim().toLowerCase())
}

/** Mounted only while the submenu is open, so the plan list is not read for a closed menu. */
function PlanChoices({ worktree }: { worktree: Worktree }): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const { plans, query: read } = usePlans()
  const bindings = usePlanBindings()
  const workspaces = useLocalWorkspaces()
  useEffect(() => {
    void refreshPlanBindings()
  }, [])

  const current =
    bindings.find((b) => b.worktree === worktree.id || b.worktree === worktree.path)?.plan ?? ''
  const shown = plans.filter((plan) => matches(plan, query))
  const note =
    read.data === undefined
      ? (read.error?.message ?? t('planner.attach.loading', 'Loading plans…'))
      : plans.length === 0
        ? t('planner.planBoard.noPlansTitle', 'No plans yet')
        : shown.length === 0
          ? t('planner.attach.noMatches', 'No plans match')
          : null

  return (
    <>
      <HostListSearchField
        inMenu
        value={query}
        onChange={setQuery}
        label={t('planner.board.searchPlans', 'Search plans')}
      />
      <DropdownMenuSeparator />
      {note ? <p className="px-2 py-1.5 text-xs text-muted-foreground">{note}</p> : null}
      <div className="scrollbar-sleek max-h-72 overflow-y-auto">
        <DropdownMenuRadioGroup value={current}>
          {shown.map((plan) => {
            const bound = bindings.find((b) => b.plan === plan.plan_id)?.worktree
            const elsewhere = bound !== undefined && plan.plan_id !== current
            return (
              <DropdownMenuRadioItem
                key={plan.plan_id}
                value={plan.plan_id}
                onSelect={() => {
                  const workspace = findWorkspace(workspaces, worktree.id)
                  if (plan.plan_id !== current && workspace) {
                    void attachPlan(plan.plan_id, workspace)
                  }
                }}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate" title={planLabel(plan)}>
                    {planLabel(plan)}
                  </span>
                  {elsewhere ? (
                    <span className="truncate text-xs text-muted-foreground">
                      {t('planner.attach.elsewhere', 'Now in {{workspace}}', {
                        workspace:
                          findWorkspace(workspaces, bound)?.name ??
                          t('planner.attach.missing', 'a missing workspace')
                      })}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {plan.finished_count}/{plan.task_count}
                </span>
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </div>
      {current ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void detachPlan(current)}>
            <Unlink className="size-3.5" />
            {t('planner.attach.remove', 'Remove from Plan')}
          </DropdownMenuItem>
        </>
      ) : null}
    </>
  )
}
