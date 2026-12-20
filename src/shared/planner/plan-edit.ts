import { isRecord, isStringList } from './planner-guards'
import type { CliError } from './planner-types'

export type PlanEditResult = {
  id: string
  name: string
  description: string
  hitl: boolean
  outcome: 'saved' | 'unchanged'
}

export type PlanEditRefusal =
  | { kind: 'sealed'; message: string }
  | { kind: 'started'; message: string }
  | { kind: 'gate'; message: string; decisions: string[] }
  | { kind: 'other'; code: string; message: string }

export function parsePlanEditResult(value: unknown): PlanEditResult | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.hitl !== 'boolean' ||
    (value.outcome !== 'saved' && value.outcome !== 'unchanged')
  ) {
    return null
  }
  return {
    id: value.id,
    name: typeof value.name === 'string' ? value.name : '',
    description: typeof value.description === 'string' ? value.description : '',
    hitl: value.hitl,
    outcome: value.outcome
  }
}

export function classifyPlanEditRefusal(error: CliError): PlanEditRefusal {
  const { code, message } = error
  switch (code) {
    case 'plan_sealed':
      return { kind: 'sealed', message }
    case 'task_started':
      return { kind: 'started', message }
    case 'workflow_gate': {
      const decisions = error.metadata?.decisions
      return { kind: 'gate', message, decisions: isStringList(decisions) ? decisions : [] }
    }
    default:
      return { kind: 'other', code, message }
  }
}
