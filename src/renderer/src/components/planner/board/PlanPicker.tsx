import { SettingsSearchableSelect } from '@/components/settings/form-controls/SettingsSearchableSelect'
import { useTranslate } from '@/i18n/use-translate'
import type { PlanSummary } from '../../../../../shared/planner/plan-list'
import { planLabel } from './plan-label'

// The empty string stands for the group of tasks outside any plan.
const NO_PLAN = ''

export function PlanPicker({
  plans,
  selectedPlanId,
  hasOrphans,
  onSelect
}: {
  plans: readonly PlanSummary[]
  selectedPlanId: string | null
  hasOrphans: boolean
  onSelect: (planId: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const noPlan = t('planner.board.noPlan', 'No plan')
  const options = plans.map((plan) => ({
    value: plan.plan_id,
    label: planLabel(plan),
    detail: `${planLabel(plan) === plan.plan_id ? '' : `${plan.plan_id} · `}${plan.finished_count}/${plan.task_count} · ${
      plan.open ? t('planner.board.planOpen', 'open') : t('planner.board.planSealed', 'sealed')
    }`
  }))
  return (
    <SettingsSearchableSelect
      compact
      ariaLabel={t('planner.board.plans', 'Plans')}
      value={selectedPlanId ?? NO_PLAN}
      disabled={plans.length === 0 && !hasOrphans}
      searchPlaceholder={t('planner.board.searchPlans', 'Search plans')}
      groups={[
        {
          key: 'plans',
          options: hasOrphans ? [...options, { value: NO_PLAN, label: noPlan }] : options
        }
      ]}
      onValueChange={(value) => onSelect(value === NO_PLAN ? null : value)}
    />
  )
}
