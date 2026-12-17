import { useCallback, useEffect, useState } from 'react'
import type { Task, TaskEvent, TaskSummary } from '../../../../../shared/planner/planner-types'
import { useCli, type Query } from '../lib/use-cli'

export type BoardState = {
  readonly list: Query<{ tasks: TaskSummary[] }>
  readonly task: Query<Task>
  readonly events: Query<{ events: TaskEvent[] }>
  readonly instructions: Query<unknown>
  /** The task shown: the picked one while it exists, else the first. */
  readonly selectedId: string | null
  /** The plan of the shown task, or null while unknown or when the store has none. */
  readonly planId: string | null
  readonly planLooked: boolean
  readonly select: (id: string | null) => void
  readonly refetchAll: () => Promise<void>
}

const LIST_POLL_MS = 5000
const TASK_POLL_MS = 3000

/** Reads the task list and the shown task, and keeps them fresh so work done by agents elsewhere shows up. */
export function useBoard(): BoardState {
  const list = useCli<{ tasks: TaskSummary[] }>(['task', 'list'], LIST_POLL_MS)
  const [picked, setPicked] = useState<string | null>(null)
  const tasks = list.data?.tasks ?? []
  const selectedId = tasks.some((p) => p.id === picked) ? picked : (tasks[0]?.id ?? null)
  const task = useCli<Task>(selectedId ? ['task', 'show', selectedId] : null, TASK_POLL_MS)
  const events = useCli<{ events: TaskEvent[] }>(
    selectedId ? ['task', 'events', selectedId, '--json'] : null,
    TASK_POLL_MS
  )
  const [plans, setPlans] = useState<{ looked: boolean; byTask: ReadonlyMap<string, string> }>({
    looked: false,
    byTask: new Map()
  })
  const taskCount = tasks.length
  useEffect(() => {
    let live = true
    window.api.planner
      .taskPlans()
      .then((found) => {
        if (live) {
          setPlans({ looked: true, byTask: new Map(found.map((f) => [f.task, f.plan])) })
        }
      })
      .catch(() => {
        if (live) {
          setPlans({ looked: true, byTask: new Map() })
        }
      })
    return () => {
      live = false
    }
  }, [taskCount])
  const planId = selectedId ? (plans.byTask.get(selectedId) ?? null) : null
  const instructions = useCli<unknown>(
    planId ? ['instructions', planId, '--json'] : null,
    TASK_POLL_MS
  )
  const refetchAll = useCallback(async (): Promise<void> => {
    await Promise.all([list.refetch(), task.refetch(), events.refetch(), instructions.refetch()])
  }, [list, task, events, instructions])
  return {
    list,
    task,
    events,
    instructions,
    selectedId,
    planId,
    planLooked: plans.looked,
    select: setPicked,
    refetchAll
  }
}
