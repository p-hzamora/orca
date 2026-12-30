/** Stop plan: no new step starts. Running steps finish, or end now with their claims cancelled. */
import { errorMessage } from '#shared/errors/error-message'
import type { CoordinatorClose, OrcaStopPort, Run } from '#shared/planner/planner-ports'
import type { Task, TaskSummary } from '#shared/planner/planner-types'
import { claimHolder, releaseArgs, taskClaims, type OpenClaim } from './release-claim'

/** Why a claim is still there after the stop. */
export type KeptReason = 'starting' | 'finished' | 'unconfirmed'
export type KeptClaim = {
  readonly task: string
  readonly step: string
  readonly reason: KeptReason
  readonly message?: string
}
export type StopResult = {
  readonly coordinator: CoordinatorClose
  readonly cancelled: number
  readonly kept: readonly KeptClaim[]
}

export async function openClaims(planId: string, run: Run): Promise<OpenClaim[]> {
  const { tasks } = await run<{ tasks: TaskSummary[] }>(['task', 'list'], { quiet: true })
  const claims: OpenClaim[] = []
  for (const summary of tasks) {
    if (summary.plan_id !== planId || !summary.statuses.claimed) {
      continue
    }
    const task = await run<Task>(['task', 'show', summary.id], { quiet: true })
    claims.push(...taskClaims(task))
  }
  return claims
}

/** Running steps finish and the coordinator records them; the plan continues once resumed. */
export async function finishRunningSteps(
  planId: string,
  ports: { readonly run: Run }
): Promise<void> {
  await ports.run<unknown>(['plan', 'stop', planId, '--yes'])
}

/** The plan stays stopped whatever fails after the first command; repeating it is safe. */
export async function stopPlanNow(
  planId: string,
  ports: { readonly run: Run } & OrcaStopPort
): Promise<StopResult> {
  await ports.run<unknown>(['plan', 'stop', planId, '--yes'])
  const coordinator = await ports.closeCoordinators(planId)
  const claims = await openClaims(planId, ports.run)
  const kept: KeptClaim[] = []
  let cancelled = 0
  const release = async (claim: OpenClaim, workerStopped: boolean): Promise<void> => {
    const { task, step, attempt } = claim
    try {
      await ports.run<unknown>(
        releaseArgs({ task, step, assignment: attempt.assignment }, workerStopped)
      )
      cancelled += 1
    } catch (error) {
      kept.push({ task, step, reason: 'unconfirmed', message: errorMessage(error) })
    }
  }
  const held: { claim: OpenClaim; dispatchId: string }[] = []
  for (const claim of claims) {
    const holder = claimHolder(claim.attempt)
    if (holder.kind === 'worker') {
      held.push({ claim, dispatchId: holder.dispatchId })
    } else if (holder.kind === 'person') {
      await release(claim, false)
    } else {
      kept.push({ task: claim.task, step: claim.step, reason: holder.kind })
    }
  }
  const stops = held.length > 0 ? await ports.stopWorkers(held.map((h) => h.dispatchId)) : []
  for (const { claim, dispatchId } of held) {
    const stop = stops.find((s) => s.dispatchId === dispatchId)
    if (stop?.outcome === 'stopped') {
      await release(claim, true)
      continue
    }
    kept.push({
      task: claim.task,
      step: claim.step,
      reason: stop?.outcome ?? 'unconfirmed',
      ...(stop?.message ? { message: stop.message } : {})
    })
  }
  return { coordinator, cancelled, kept }
}
