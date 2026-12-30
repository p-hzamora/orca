/** Cancels claims. A claim held by an Orca worker is cancelled only once that worker no longer runs. */
import { translate } from '@/i18n/i18n'
import { isRecord } from '#shared/planner/planner-guards'
import type { OrcaStopPort, Run } from '#shared/planner/planner-ports'
import type { Attempt, Task } from '#shared/planner/planner-types'
import { openAttempt } from './board'

/** `starting`: given to Orca, but no worker is recorded for it yet. */
export type ClaimHolder =
  | { readonly kind: 'person' }
  | { readonly kind: 'starting' }
  | { readonly kind: 'worker'; readonly dispatchId: string }

export function claimHolder(attempt: Pick<Attempt, 'dispatch'>): ClaimHolder {
  if (!isRecord(attempt.dispatch)) {
    return { kind: 'person' }
  }
  const id = attempt.dispatch.dispatch_id
  return typeof id === 'string' && id !== ''
    ? { kind: 'worker', dispatchId: id }
    : { kind: 'starting' }
}

export type OpenClaim = {
  readonly task: string
  readonly step: string
  readonly attempt: Attempt
}

export function taskClaims(task: Pick<Task, 'id' | 'steps'>): OpenClaim[] {
  return Object.entries(task.steps).flatMap(([step, value]) => {
    const attempt = value.status === 'claimed' ? openAttempt(value) : undefined
    return attempt ? [{ task: task.id, step, attempt }] : []
  })
}

export function releaseArgs(
  claim: { readonly task: string; readonly step: string; readonly assignment: string },
  workerStopped: boolean
): string[] {
  const { task, step, assignment } = claim
  return ['step', 'release', task, step, assignment, ...(workerStopped ? ['--force'] : []), '--yes']
}

/** Cancels one claim, stopping its worker first. Throws when the worker may still run. */
export async function cancelClaim(
  claim: OpenClaim,
  ports: { readonly run: Run } & Pick<OrcaStopPort, 'stopWorkers'>
): Promise<void> {
  const { task, step, attempt } = claim
  const holder = claimHolder(attempt)
  if (holder.kind === 'worker') {
    const [stop] = await ports.stopWorkers([holder.dispatchId])
    if (!stop || stop.outcome === 'unconfirmed') {
      throw new Error(
        translate(
          'planner.stop.workerUnconfirmed',
          'Orca could not confirm that the worker stopped, so the claim stays. {{value0}}',
          { value0: stop?.message ?? '' }
        ).trim()
      )
    }
  }
  await ports.run<unknown>(
    releaseArgs({ task, step, assignment: attempt.assignment }, holder.kind === 'worker')
  )
}
