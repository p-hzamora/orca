import {
  classifyTaskEditRefusal,
  parseTaskEditResult,
  type TaskEditRefusal,
  type TaskEditResult
} from '#shared/planner/task-edit'
import type { CliError, TaskTicket } from '#shared/planner/planner-types'
import { ticketArgs } from '#shared/planner/request-ticket'
import { toCliError } from '../lib/planner-client'
import { malformedReply, type Run } from './delete-plan-flow'

export type EditOutcome =
  | { status: 'saved'; result: TaskEditResult }
  | { status: 'refused'; refusal: TaskEditRefusal }
  | { status: 'failed'; error: CliError }

/** `task edit` changes the request in place; the CLI refuses once work started or the plan is compiled. */
export async function editTask(
  id: string,
  request: string,
  /** The ticket to link, null to drop it, undefined to leave it as it is. */
  ticket: TaskTicket | null | undefined,
  ports: { run: Run }
): Promise<EditOutcome> {
  const link = ticket ? ticketArgs(ticket) : ticket === null ? ['--no-ticket'] : []
  try {
    const raw = await ports.run<unknown>(
      ['task', 'edit', id, '--request', '@file:request.md', ...link, '--yes'],
      { files: { 'request.md': request } }
    )
    const result = parseTaskEditResult(raw)
    return result
      ? { status: 'saved', result }
      : {
          status: 'failed',
          error: malformedReply()
        }
  } catch (caught) {
    const error = toCliError(caught)
    const refusal = classifyTaskEditRefusal(error)
    return refusal.kind === 'other' ? { status: 'failed', error } : { status: 'refused', refusal }
  }
}
