import {
  classifyPlanEditRefusal,
  parsePlanEditResult,
  type PlanEditRefusal,
  type PlanEditResult
} from '../../../../../shared/planner/plan-edit'
import type { PlanSummary } from '../../../../../shared/planner/plan-list'
import type { CliError } from '../../../../../shared/planner/planner-types'
import { translate } from '@/i18n/i18n'
import { toCliError } from '../lib/planner-client'
import { malformedReply, type Run } from './delete-plan-flow'
import type { PlanCard } from './plan-board'

export type PlanDraft = { name: string; description: string; hitl: boolean }

export type EditPlanView =
  | { phase: 'editing' }
  | { phase: 'saving' }
  | { phase: 'refused'; refusal: PlanEditRefusal }
  | { phase: 'failed'; error: CliError }

export type PlanEditOutcome =
  | { status: 'saved'; result: PlanEditResult }
  | { status: 'refused'; refusal: PlanEditRefusal }
  | { status: 'failed'; error: CliError }

export type PlanEditState = { readOnly: boolean; hitlLocked: boolean; reason: string | undefined }

type PlanFields = Pick<PlanSummary, 'plan_id' | 'name' | 'description' | 'hitl'>

/** A sealed plan is read-only; once any task moved past ready, human in the loop is fixed. The CLI stays authoritative. */
export function planEditState(
  plan: Pick<PlanSummary, 'open'>,
  cards: readonly PlanCard[]
): PlanEditState {
  if (!plan.open) {
    return {
      readOnly: true,
      hitlLocked: true,
      reason: translate(
        'planner.board.planSealedReadOnly',
        'Built from a plan file: its name, description and settings are fixed.'
      )
    }
  }
  const started = cards.some(
    (card) =>
      card.done > 0 ||
      card.needsYou > 0 ||
      card.column === 'running' ||
      card.column === 'waiting' ||
      card.column === 'failed' ||
      card.column === 'done'
  )
  return started
    ? {
        readOnly: false,
        hitlLocked: true,
        reason: translate(
          'planner.board.hitlLockedStarted',
          'Human in the loop cannot change once a task has started.'
        )
      }
    : { readOnly: false, hitlLocked: false, reason: undefined }
}

/** Only the changed fields are sent; "" clears text. Null when nothing changed. */
export function buildPlanEditArgv(plan: PlanFields, draft: PlanDraft): string[] | null {
  const flags: string[] = []
  if (draft.name !== (plan.name ?? '')) {
    flags.push('--name', draft.name)
  }
  if (draft.description !== (plan.description ?? '')) {
    flags.push('--description', draft.description)
  }
  if (draft.hitl !== plan.hitl) {
    flags.push(draft.hitl ? '--hitl' : '--no-hitl')
  }
  return flags.length === 0 ? null : ['plan', 'edit', plan.plan_id, ...flags, '--yes']
}

export async function editPlan(
  plan: PlanFields,
  draft: PlanDraft,
  ports: { run: Run }
): Promise<PlanEditOutcome> {
  const argv = buildPlanEditArgv(plan, draft)
  if (argv === null) {
    return {
      status: 'saved',
      result: {
        id: plan.plan_id,
        name: draft.name,
        description: draft.description,
        hitl: draft.hitl,
        outcome: 'unchanged'
      }
    }
  }
  try {
    const result = parsePlanEditResult(await ports.run<unknown>(argv))
    return result ? { status: 'saved', result } : { status: 'failed', error: malformedReply() }
  } catch (caught) {
    const error = toCliError(caught)
    const refusal = classifyPlanEditRefusal(error)
    return refusal.kind === 'other' ? { status: 'failed', error } : { status: 'refused', refusal }
  }
}
