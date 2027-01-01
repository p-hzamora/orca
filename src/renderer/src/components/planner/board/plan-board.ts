/** Where each task of a plan sits on the plan board, from `plan show` and `task list`. Pure, no I/O. */
import type {
  Plan,
  PlanTask,
  StepStatus,
  TaskSummary,
  TaskTicket
} from '#shared/planner/planner-types'
import { requestSummary } from '#shared/planner/request-ticket'
import type { Column } from './board'

export type PlanCard = {
  readonly id: string
  readonly column: Column
  readonly request: string
  readonly workflow: string | null
  readonly done: number
  readonly total: number
  readonly nextStep: string
  /** Other tasks of the plan a pending step of this one still waits on, in plan order. */
  readonly waitsFor: readonly string[]
  readonly needsYou: number
  /** Absolute project folder the task runs in; absent for a task without one. */
  readonly project?: string
  readonly ticket?: TaskTicket
}

function statusCounts(
  summary: TaskSummary | undefined,
  planTask: PlanTask | undefined
): Partial<Record<StepStatus, number>> {
  if (!planTask) {
    return summary?.statuses ?? {}
  }
  const counts: Partial<Record<StepStatus, number>> = {}
  for (const step of Object.values(planTask.steps)) {
    counts[step.status] = (counts[step.status] ?? 0) + 1
  }
  return counts
}

/**
 * The column of one task. Readiness comes from `plan show` when the task is in a plan, because
 * `task list` ignores cross-task links and would call a task held by its producer ready.
 */
export function taskColumn(
  summary: TaskSummary | undefined,
  planTask: PlanTask | undefined
): Column {
  const finished = planTask ? planTask.finished : summary?.next_step === 'review'
  if (finished) {
    return 'done'
  }
  const counts = statusCounts(summary, planTask)
  if ((counts.failed ?? 0) > 0) {
    return 'failed'
  }
  if ((summary?.waiting.length ?? 0) > 0) {
    return 'waiting'
  }
  if ((counts.claimed ?? 0) + (counts.split ?? 0) > 0) {
    return 'running'
  }
  const ready = planTask ? planTask.ready : (summary?.ready ?? [])
  return ready.length > 0 ? 'ready' : 'blocked'
}

/** The tasks a task's held steps wait on, from the plan's `TASK:STEP` blockers. */
export function waitsFor(plan: Pick<Plan, 'blocked' | 'order'>, taskId: string): string[] {
  const found = new Set<string>()
  for (const [ref, blockers] of Object.entries(plan.blocked)) {
    if (!ref.startsWith(`${taskId}:`)) {
      continue
    }
    for (const blocker of blockers) {
      const other = blocker.split(':')[0]
      if (other && other !== taskId) {
        found.add(other)
      }
    }
  }
  return plan.order.filter((id) => found.has(id))
}

function started(planTask: PlanTask): boolean {
  return Object.values(planTask.steps).some((s) => s.status !== 'pending' && s.status !== 'skipped')
}

/** The unfinished tasks linked into a task that has not started: `orca start` refuses it until they finish. */
function startWaitsFor(plan: Plan, taskId: string): string[] {
  const planTask = plan.tasks[taskId]
  if (!planTask || planTask.finished || started(planTask)) {
    return []
  }
  return plan.links
    .filter((l) => l.to_task === taskId && !plan.tasks[l.from_task]?.finished)
    .map((l) => l.from_task)
}

/**
 * The waits the plan has that no link records (tasks writing the same files run one at a time).
 * A wait already implied through another one is left out, so the graph shows only the chain.
 */
export function unlinkedWaits(
  cards: readonly Pick<PlanCard, 'id' | 'waitsFor'>[],
  links: readonly { readonly fromTask: string; readonly toTask: string }[]
): { from: string; to: string }[] {
  const waitsOf = new Map(cards.map((c) => [c.id, c.waitsFor]))
  return cards.flatMap((card) =>
    card.waitsFor
      .filter(
        (from) =>
          waitsOf.has(from) &&
          !links.some((l) => l.fromTask === from && l.toTask === card.id) &&
          !card.waitsFor.some((via) => waitsOf.get(via)?.includes(from))
      )
      .map((from) => ({ from, to: card.id }))
  )
}

/** One card per task: the plan's tasks in plan order, then any listed task the plan does not name. */
export function planCards(plan: Plan | undefined, summaries: readonly TaskSummary[]): PlanCard[] {
  const byId = new Map(summaries.map((s) => [s.id, s]))
  const planIds = plan ? (plan.order.length > 0 ? plan.order : Object.keys(plan.tasks)) : []
  const ids = [...new Set([...planIds, ...summaries.map((s) => s.id)])]
  return ids.map((id): PlanCard => {
    const summary = byId.get(id)
    const planTask = plan?.tasks[id]
    const counts = statusCounts(summary, planTask)
    const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0)
    const project = planTask?.project ?? summary?.project
    const column = taskColumn(summary, planTask)
    const startWaits = plan ? startWaitsFor(plan, id) : []
    const waits = new Set(plan ? [...waitsFor(plan, id), ...startWaits] : [])
    return {
      id,
      column: column === 'ready' && startWaits.length > 0 ? 'blocked' : column,
      request: requestSummary(summary?.request ?? '', summary?.ticket),
      workflow: planTask?.workflow ?? summary?.workflow ?? null,
      done: (counts.completed ?? 0) + (counts.skipped ?? 0),
      total,
      nextStep: planTask?.next_step ?? summary?.next_step ?? '',
      waitsFor: planIds.filter((other) => waits.has(other)),
      needsYou: summary?.waiting.length ?? 0,
      ...(project ? { project } : {}),
      ...(summary?.ticket ? { ticket: summary.ticket } : {})
    }
  })
}
