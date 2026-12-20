import {
  classifyTaskEditRefusal,
  parseTaskEditResult,
  type TaskEditRefusal,
  type TaskEditResult
} from '../../../../../shared/planner/task-edit'
import { translate } from '@/i18n/i18n'
import type { CliError, Task } from '../../../../../shared/planner/planner-types'
import { toCliError } from '../lib/planner-client'
import { malformedReply, type Run } from './delete-plan-flow'

export type EditOutcome =
  | { status: 'saved'; result: TaskEditResult }
  | { status: 'refused'; refusal: TaskEditRefusal }
  | { status: 'failed'; error: CliError }

export type EditTaskProjectState = { editable: boolean; reason: string | undefined }

/** The project moves only while no step has left `pending`; the CLI refuses the same case. */
export function projectEditState(
  task: Partial<Pick<Task, 'steps' | 'project'>>
): EditTaskProjectState {
  const started = Object.values(task.steps ?? {}).some((step) => step.status !== 'pending')
  return started
    ? {
        editable: false,
        reason: translate(
          'planner.project.startedLocked',
          'The project cannot change once the task has started.'
        )
      }
    : { editable: true, reason: undefined }
}

/** `task edit` changes the request in place (and the project when given); the CLI refuses once work started or the plan is compiled. */
export async function editTask(
  id: string,
  request: string,
  ports: { run: Run },
  project?: string
): Promise<EditOutcome> {
  try {
    const raw = await ports.run<unknown>(
      [
        'task',
        'edit',
        id,
        '--request',
        '@file:request.md',
        ...(project ? ['--project', project] : []),
        '--yes'
      ],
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
