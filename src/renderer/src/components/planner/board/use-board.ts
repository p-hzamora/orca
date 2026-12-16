import { useCallback, useState } from 'react'
import type { Plan, PlanEvent, PlanSummary } from '../../../../../shared/planner/planner-types'
import { useCli, type Query } from '../lib/use-cli'

export type BoardState = {
  readonly list: Query<{ plans: PlanSummary[] }>
  readonly plan: Query<Plan>
  readonly events: Query<{ events: PlanEvent[] }>
  readonly instructions: Query<unknown>
  /** The plan shown: the picked one while it exists, else the first. */
  readonly selectedId: string | null
  readonly select: (id: string | null) => void
  readonly refetchAll: () => Promise<void>
}

const LIST_POLL_MS = 5000
const PLAN_POLL_MS = 3000

/** Reads the plan list and the shown plan, and keeps them fresh so work done by agents elsewhere shows up. */
export function useBoard(): BoardState {
  const list = useCli<{ plans: PlanSummary[] }>(['plan', 'list'], LIST_POLL_MS)
  const [picked, setPicked] = useState<string | null>(null)
  const plans = list.data?.plans ?? []
  const selectedId = plans.some((p) => p.id === picked) ? picked : (plans[0]?.id ?? null)
  const plan = useCli<Plan>(selectedId ? ['plan', 'show', selectedId] : null, PLAN_POLL_MS)
  const events = useCli<{ events: PlanEvent[] }>(
    selectedId ? ['plan', 'events', selectedId, '--json'] : null,
    PLAN_POLL_MS
  )
  const instructions = useCli<unknown>(
    selectedId ? ['instructions', selectedId, '--json'] : null,
    PLAN_POLL_MS
  )
  const refetchAll = useCallback(async (): Promise<void> => {
    await Promise.all([list.refetch(), plan.refetch(), events.refetch(), instructions.refetch()])
  }, [list, plan, events, instructions])
  return { list, plan, events, instructions, selectedId, select: setPicked, refetchAll }
}
