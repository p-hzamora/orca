import {
  classifyTaskEditRefusal,
  parseTaskEditResult,
  type TaskEditRefusal,
  type TaskEditResult
} from '../../../../../shared/planner/task-edit'
import type { CliError } from '../../../../../shared/planner/planner-types'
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
  ports: { run: Run }
): Promise<EditOutcome> {
  try {
    const raw = await ports.run<unknown>(
      ['task', 'edit', id, '--request', '@file:request.md', '--yes'],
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
