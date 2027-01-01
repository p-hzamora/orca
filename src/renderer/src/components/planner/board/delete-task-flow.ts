/** `task delete`: a dry run says what goes, or why the task cannot go. */
import { isRecord, isStringList } from '#shared/planner/planner-guards'
import type { OrcaStopPort, Run } from '#shared/planner/planner-ports'
import type { CliError, Task } from '#shared/planner/planner-types'
import { toCliError } from '../lib/planner-client'
import { cancelClaim, taskClaims, type OpenClaim } from './release-claim'

export type TaskDeletePreview = {
  /** Its unfinished work is lost, so the delete needs `--force`. */
  readonly unfinished: boolean
  readonly evidenceFiles: number
  /** Tasks that only wait for this one; they no longer will. */
  readonly waitedBy: readonly string[]
  /** It has a workspace of its own, which stays open. */
  readonly hasWorkspace: boolean
}
export type TaskDeleteStep =
  | { readonly status: 'preview'; readonly preview: TaskDeletePreview }
  | { readonly status: 'claimed'; readonly claims: readonly OpenClaim[] }
  | { readonly status: 'used'; readonly by: readonly string[] }
  | { readonly status: 'refused'; readonly error: CliError }

function toStep(error: CliError, unfinished: boolean): TaskDeleteStep {
  const data = isRecord(error.metadata) ? error.metadata : {}
  if (error.code === 'confirmation_required') {
    return {
      status: 'preview',
      preview: {
        unfinished,
        evidenceFiles: typeof data.evidence_files === 'number' ? data.evidence_files : 0,
        waitedBy: isStringList(data.waited_by) ? data.waited_by : [],
        hasWorkspace: data.receipt === true
      }
    }
  }
  if (error.code === 'task_outputs_used' && isStringList(data.used_by)) {
    return { status: 'used', by: data.used_by }
  }
  return { status: 'refused', error }
}

async function dryRun(taskId: string, force: boolean, run: Run): Promise<CliError> {
  try {
    await run<unknown>(['task', 'delete', taskId, ...(force ? ['--force'] : [])], { quiet: true })
  } catch (error) {
    return toCliError(error)
  }
  throw new Error('A dry run must not delete.')
}

export async function previewDeleteTask(taskId: string, run: Run): Promise<TaskDeleteStep> {
  const first = await dryRun(taskId, false, run)
  const unfinished = first.code === 'task_unfinished'
  const error = unfinished ? await dryRun(taskId, true, run) : first
  if (error.code !== 'plan_step_active') {
    return toStep(error, unfinished)
  }
  const claims = taskClaims(await run<Task>(['task', 'show', taskId], { quiet: true }))
  return claims.length > 0 ? { status: 'claimed', claims } : { status: 'refused', error }
}

/** Cancels the claims, then says what goes now; the caller deletes only on a `preview`. */
export async function cancelClaimsOf(
  taskId: string,
  claims: readonly OpenClaim[],
  ports: { readonly run: Run } & Pick<OrcaStopPort, 'stopWorkers'>
): Promise<TaskDeleteStep> {
  for (const claim of claims) {
    await cancelClaim(claim, ports)
  }
  return previewDeleteTask(taskId, ports.run)
}
