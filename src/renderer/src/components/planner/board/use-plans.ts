import { useMemo } from 'react'
import { parsePlanList, type PlanSummary } from '../../../../../shared/planner/plan-list'
import { useCli, type Query } from '../lib/use-cli'

const LIST_POLL_MS = 5000

/** The plans of the store, from `plan list`; a malformed reply reads as no plans and keeps the query error. */
export function usePlans(): { plans: readonly PlanSummary[]; query: Query<unknown> } {
  const query = useCli<unknown>(['plan', 'list'], LIST_POLL_MS)
  const plans = useMemo(() => parsePlanList(query.data) ?? [], [query.data])
  return { plans, query }
}
