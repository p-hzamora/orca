import {
  classifyPlanDeleteRefusal,
  parsePlanDeletePreview,
  parsePlanDeleteResult,
  type PlanDeleteCounts,
  type PlanDeleteRefusal
} from '../../../../../shared/planner/plan-delete'
import type { CliError, RunOptions } from '../../../../../shared/planner/planner-types'
import { translate } from '@/i18n/i18n'
import { toCliError } from '../lib/planner-client'

export type Run = <T>(args: string[], options?: RunOptions) => Promise<T>

export type DeletePlanStep =
  | { status: 'preview'; counts: PlanDeleteCounts }
  | { status: 'refused'; refusal: PlanDeleteRefusal }
  | { status: 'failed'; error: CliError }

export type DeletePlanOutcome =
  | { status: 'deleted'; counts: PlanDeleteCounts }
  | { status: 'refused'; refusal: PlanDeleteRefusal }
  | { status: 'failed'; error: CliError }

export function malformedReply(): CliError {
  return {
    code: 'bad_reply',
    message: translate('planner.board.badReply', 'The planner returned a reply the UI cannot read.')
  }
}

function plainArgs(id: string, force: boolean): string[] {
  return ['plan', 'delete', id, ...(force ? ['--force'] : [])]
}

/** Dry run: the CLI answers `confirmation_required` with the counts; nothing is removed. */
export async function previewDeletePlan(
  id: string,
  force: boolean,
  ports: { run: Run }
): Promise<DeletePlanStep> {
  try {
    await ports.run<unknown>(plainArgs(id, force))
    return { status: 'failed', error: malformedReply() }
  } catch (caught) {
    const error = toCliError(caught)
    const counts = parsePlanDeletePreview(error)
    if (counts) {
      return { status: 'preview', counts }
    }
    const refusal = classifyPlanDeleteRefusal(error)
    if (refusal.kind !== 'other') {
      return { status: 'refused', refusal }
    }
    return {
      status: 'failed',
      error: error.code === 'confirmation_required' ? malformedReply() : error
    }
  }
}

export async function deletePlan(
  id: string,
  force: boolean,
  ports: { run: Run }
): Promise<DeletePlanOutcome> {
  try {
    const counts = parsePlanDeleteResult(
      await ports.run<unknown>([...plainArgs(id, force), '--yes'])
    )
    return counts ? { status: 'deleted', counts } : { status: 'failed', error: malformedReply() }
  } catch (caught) {
    const error = toCliError(caught)
    const refusal = classifyPlanDeleteRefusal(error)
    return refusal.kind === 'other' ? { status: 'failed', error } : { status: 'refused', refusal }
  }
}
