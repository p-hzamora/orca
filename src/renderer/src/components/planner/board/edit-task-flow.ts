import {
  classifyTaskEditRefusal,
  parseTaskEditResult,
  type TaskEditRefusal,
  type TaskEditResult
} from '#shared/planner/task-edit'
import type { CliError, Task, TaskTicket, Workflow } from '#shared/planner/planner-types'
import { ticketArgs } from '#shared/planner/request-ticket'
import { toCliError } from '../lib/planner-client'
import { malformedReply, type Run } from './delete-plan-flow'

export type EditOutcome =
  | { status: 'saved'; result: TaskEditResult }
  | { status: 'refused'; refusal: TaskEditRefusal }
  | { status: 'failed'; error: CliError }

export type WorkflowDraft = {
  readonly id: string
  readonly version: number
  readonly params: Readonly<Record<string, string>>
}

/** The workflow a task was built from, out of its `ID@VERSION`; null for a task without one. */
export function savedWorkflow(task: Pick<Task, 'workflow' | 'params'>): WorkflowDraft | null {
  const [id, version] = task.workflow?.split('@') ?? []
  return id && version ? { id, version: Number(version), params: task.params } : null
}

/** `--workflow` starts from no parameters, so every set one goes with it and a cleared one gets its default. */
export function workflowArgs(
  saved: WorkflowDraft | null,
  picked: WorkflowDraft,
  chosen: Pick<Workflow, 'params'> | undefined
): string[] {
  const params = Object.entries(picked.params).filter(
    ([name, value]) => value !== '' && (chosen === undefined || name in chosen.params)
  )
  const unchanged =
    saved?.id === picked.id &&
    saved.version === picked.version &&
    params.length === Object.keys(saved.params).length &&
    params.every(([name, value]) => saved.params[name] === value)
  return unchanged
    ? []
    : [
        '--workflow',
        `${picked.id}@${picked.version}`,
        ...params.flatMap(([name, value]) => ['--param', `${name}=${value}`])
      ]
}

/** `task edit` changes the task in place; the CLI refuses once work started or the plan is compiled. */
export async function editTask(
  id: string,
  request: string,
  /** The ticket to link, null to drop it, undefined to leave it as it is. */
  ticket: TaskTicket | null | undefined,
  /** Flags for the workflow and the links, from `workflowArgs` and `takesArgs`. */
  wiring: readonly string[],
  ports: { run: Run }
): Promise<EditOutcome> {
  const link = ticket ? ticketArgs(ticket) : ticket === null ? ['--no-ticket'] : []
  try {
    const raw = await ports.run<unknown>(
      ['task', 'edit', id, '--request', '@file:request.md', ...link, ...wiring, '--yes'],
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
