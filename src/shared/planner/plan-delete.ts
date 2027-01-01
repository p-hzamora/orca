import { isRecord } from './planner-guards'
import type { CliError } from './planner-types'

export type PlanDeleteCounts = {
  planId: string
  tasks: number
  links: number
  evidenceFiles: number
  pins: number
  runs: number
  receipt: boolean
}

export type PlanDeleteRefusal =
  | { kind: 'forceable'; code: 'plan_unfinished' | 'plan_finished' | 'plan_bound'; message: string }
  | { kind: 'blocked'; code: 'plan_step_active'; message: string }
  | { kind: 'unknown'; code: 'unknown_plan'; message: string }
  | { kind: 'other'; code: string; message: string }

function parseCounts(value: unknown): PlanDeleteCounts | null {
  if (
    !isRecord(value) ||
    typeof value.plan_id !== 'string' ||
    typeof value.tasks !== 'number' ||
    typeof value.links !== 'number' ||
    typeof value.evidence_files !== 'number' ||
    typeof value.pins !== 'number' ||
    typeof value.runs !== 'number' ||
    typeof value.receipt !== 'boolean'
  ) {
    return null
  }
  return {
    planId: value.plan_id,
    tasks: value.tasks,
    links: value.links,
    evidenceFiles: value.evidence_files,
    pins: value.pins,
    runs: value.runs,
    receipt: value.receipt
  }
}

/** `confirmation_required` error metadata (the dry run) as counts; null if another error or malformed. */
export function parsePlanDeletePreview(error: CliError): PlanDeleteCounts | null {
  return error.code === 'confirmation_required' ? parseCounts(error.metadata) : null
}

/** Success result `{ outcome: 'deleted', ...counts }`; null when malformed. */
export function parsePlanDeleteResult(value: unknown): PlanDeleteCounts | null {
  return isRecord(value) && value.outcome === 'deleted' ? parseCounts(value) : null
}

export function classifyPlanDeleteRefusal(error: CliError): PlanDeleteRefusal {
  const { code, message } = error
  switch (code) {
    case 'plan_unfinished':
    case 'plan_finished':
    case 'plan_bound':
      return { kind: 'forceable', code, message }
    case 'plan_step_active':
      return { kind: 'blocked', code, message }
    case 'unknown_plan':
      return { kind: 'unknown', code, message }
    default:
      return { kind: 'other', code, message }
  }
}
