import { isRecord } from './planner-guards'
import type { Worker } from './planner-types'

export type PlanSummary = {
  plan_id: string
  open: boolean
  hitl: boolean
  task_count: number
  finished_count: number
  name?: string
  description?: string
  /** The plan's default agents; null when unset, absent from an older engine. */
  coordinator?: Worker | null
  worker?: Worker | null
  /** No step can start until the plan is resumed. */
  stopped?: boolean
}

function parseAgent(value: unknown): Worker | null {
  return isRecord(value) && typeof value.model === 'string'
    ? { model: value.model, effort: typeof value.effort === 'string' ? value.effort : null }
    : null
}

function parseSummary(value: unknown): PlanSummary | null {
  if (
    !isRecord(value) ||
    typeof value.plan_id !== 'string' ||
    typeof value.open !== 'boolean' ||
    typeof value.hitl !== 'boolean' ||
    typeof value.task_count !== 'number' ||
    typeof value.finished_count !== 'number'
  ) {
    return null
  }
  return {
    plan_id: value.plan_id,
    open: value.open,
    hitl: value.hitl,
    task_count: value.task_count,
    finished_count: value.finished_count,
    name: typeof value.name === 'string' ? value.name : '',
    description: typeof value.description === 'string' ? value.description : '',
    coordinator: parseAgent(value.coordinator),
    worker: parseAgent(value.worker),
    stopped: value.stopped === true
  }
}

/** `{ plans: [...] }` from `plan list --json`; null when the shape is wrong. */
export function parsePlanList(value: unknown): PlanSummary[] | null {
  if (!isRecord(value) || !Array.isArray(value.plans)) {
    return null
  }
  const plans: PlanSummary[] = []
  for (const entry of value.plans) {
    const plan = parseSummary(entry)
    if (plan === null) {
      return null
    }
    plans.push(plan)
  }
  return plans
}
