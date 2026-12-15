import { translate } from '@/i18n/i18n'
import type {
  DispatchOutcome,
  ExecuteModels,
  ExecutePorts,
  OrcaTarget
} from '../../../../../shared/planner/planner-ports'
import {
  buildCoordinatorPrompt,
  buildDispatchArgs,
  coordinatorSteps,
  dispatchSteps,
  missingTargets,
  toInstructions,
  validTargetValue
} from './execute'

export type ExecuteResult =
  | { status: 'started' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string }

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

async function resolveRepo(
  ports: ExecutePorts,
  models: ExecuteModels
): Promise<string | undefined> {
  const cfg = await ports.readConfig()
  let repo = cfg.repo
  const missing = missingTargets(cfg)
  if (missing.length > 0) {
    const answer = await ports.askTargets(missing)
    if (answer === null) {
      return undefined
    }
    repo = answer.repo ?? repo
    if (answer.save && repo && validTargetValue(repo) && validTargetValue(models.worker)) {
      await ports.saveConfig({ repo, model: models.worker })
    }
  }
  if (!repo || !validTargetValue(repo)) {
    throw new Error('Repository is required.')
  }
  return repo
}

/** Dispatches every ready step on the worker model, then opens the coordinator terminal. Failures come back as a result. */
export async function executePlan(
  id: string,
  ports: ExecutePorts,
  models: ExecuteModels
): Promise<ExecuteResult> {
  try {
    const instructions = toInstructions(
      await ports.run<unknown>(['instructions', id, '--json'], { quiet: true })
    )
    const steps = dispatchSteps(instructions)
    if (steps.length === 0 && coordinatorSteps(instructions).length === 0) {
      return {
        status: 'failed',
        message: translate('planner.execute.nothingToRun', 'Nothing is ready to execute.')
      }
    }
    if (!validTargetValue(models.worker)) {
      throw new Error('Worker model is invalid.')
    }
    const repo = await resolveRepo(ports, models)
    if (repo === undefined) {
      return { status: 'cancelled' }
    }
    const target: OrcaTarget = {
      run: '',
      repo,
      model: models.worker,
      ...(models.effort ? { effort: models.effort } : {})
    }
    for (const step of steps) {
      const task = step.node ?? ''
      let outcome: DispatchOutcome
      try {
        await ports.run(buildDispatchArgs(step, target))
        outcome = { task, status: 'dispatched' }
      } catch (error) {
        outcome = { task, status: 'failed', message: messageOf(error) }
      }
      ports.onOutcome?.(outcome)
    }
    await ports.startCoordinator(
      buildCoordinatorPrompt({ plan: id, models, steps }),
      target,
      models.coordinator
    )
    return { status: 'started' }
  } catch (error) {
    return { status: 'failed', message: messageOf(error) }
  }
}
