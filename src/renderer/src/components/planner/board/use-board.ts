import { useCallback, useState } from 'react'
import type { PlanSummary } from '../../../../../shared/planner/plan-list'
import type { Task, TaskEvent, TaskSummary } from '../../../../../shared/planner/planner-types'
import { useCli, type Query } from '../lib/use-cli'
import { usePlans } from './use-plans'

export type BoardState = {
  readonly list: Query<{ tasks: TaskSummary[] }>
  readonly plans: readonly PlanSummary[]
  readonly plansQuery: Query<unknown>
  readonly task: Query<Task>
  readonly events: Query<{ events: TaskEvent[] }>
  readonly instructions: Query<unknown>
  /** The plan shown: the picked one while it exists, else the first; null is the group of tasks outside any plan. */
  readonly selectedPlanId: string | null
  /** The tasks of the shown plan (or of the no-plan group). */
  readonly tasksInPlan: readonly TaskSummary[]
  readonly hasOrphans: boolean
  /** The task shown: the picked one while it is in the shown plan, else the first. */
  readonly selectedId: string | null
  /** The plan of the shown task, or null while unknown or for a task outside any plan. */
  readonly planId: string | null
  readonly selectPlan: (id: string | null) => void
  readonly select: (id: string | null) => void
  readonly refetchAll: () => Promise<void>
}

const LIST_POLL_MS = 5000
const TASK_POLL_MS = 3000

/** Reads the plans, the task list and the shown task, and keeps them fresh so work done by agents elsewhere shows up. */
export function useBoard(): BoardState {
  const list = useCli<{ tasks: TaskSummary[] }>(['task', 'list'], LIST_POLL_MS)
  const { plans, query: plansQuery } = usePlans()
  const [pickedPlan, setPickedPlan] = useState<string | null | undefined>(undefined)
  const [picked, setPicked] = useState<string | null>(null)
  const tasks = list.data?.tasks ?? []
  const hasOrphans = tasks.some((p) => p.plan_id === null)
  const planKnown =
    pickedPlan === null ? hasOrphans : plans.some((plan) => plan.plan_id === pickedPlan)
  const selectedPlanId =
    pickedPlan !== undefined && planKnown ? pickedPlan : (plans[0]?.plan_id ?? null)
  const tasksInPlan = tasks.filter((p) => p.plan_id === selectedPlanId)
  const selectedId = tasksInPlan.some((p) => p.id === picked)
    ? picked
    : (tasksInPlan[0]?.id ?? null)
  const task = useCli<Task>(selectedId ? ['task', 'show', selectedId] : null, TASK_POLL_MS)
  const events = useCli<{ events: TaskEvent[] }>(
    selectedId ? ['task', 'events', selectedId, '--json'] : null,
    TASK_POLL_MS
  )
  const planId = task.data?.plan_id ?? null
  const instructions = useCli<unknown>(
    planId ? ['instructions', planId, '--json'] : null,
    TASK_POLL_MS
  )
  const refetchAll = useCallback(async (): Promise<void> => {
    await Promise.all([
      list.refetch(),
      plansQuery.refetch(),
      task.refetch(),
      events.refetch(),
      instructions.refetch()
    ])
  }, [list, plansQuery, task, events, instructions])
  return {
    list,
    plans,
    plansQuery,
    task,
    events,
    instructions,
    selectedPlanId,
    tasksInPlan,
    hasOrphans,
    selectedId,
    planId,
    selectPlan: setPickedPlan,
    select: setPicked,
    refetchAll
  }
}
