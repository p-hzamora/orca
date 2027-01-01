import { isRecord, isStringList } from './planner-guards'
import type { CliError } from './planner-types'

export type TaskEditResult = {
  id: string
  planId: string | null
  outcome: 'edited' | 'unchanged'
  workflow: string | null
}

export type TaskEditRefusal =
  | { kind: 'started'; message: string }
  | { kind: 'sealed'; message: string }
  | { kind: 'invalid'; message: string; errors: string[] }
  | { kind: 'other'; code: string; message: string }

export function parseTaskEditResult(value: unknown): TaskEditResult | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    (value.outcome !== 'edited' && value.outcome !== 'unchanged')
  ) {
    return null
  }
  return {
    id: value.id,
    planId: typeof value.plan_id === 'string' ? value.plan_id : null,
    outcome: value.outcome,
    workflow: typeof value.workflow === 'string' ? value.workflow : null
  }
}

export function classifyTaskEditRefusal(error: CliError): TaskEditRefusal {
  const { code, message } = error
  switch (code) {
    case 'task_started':
      return { kind: 'started', message }
    case 'plan_sealed':
      return { kind: 'sealed', message }
    case 'invalid_plan': {
      const errors = error.metadata?.errors
      return { kind: 'invalid', message, errors: isStringList(errors) ? errors : [] }
    }
    default:
      return { kind: 'other', code, message }
  }
}
