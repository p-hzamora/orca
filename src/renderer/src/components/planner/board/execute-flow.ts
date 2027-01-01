import { errorMessage } from '#shared/errors/error-message'
import { translate } from '@/i18n/i18n'
import type {
  ExecuteModels,
  ExecutePorts,
  OrcaTarget,
  TargetConfig
} from '#shared/planner/planner-ports'
import {
  buildCoordinatorPrompt,
  coordinatorSteps,
  dispatchSteps,
  missingTargets,
  toInstructions,
  validTargetValue
} from './execute'
import { agentsOf, planAgentFlags, type PlanAgents } from './plan-agents'
import { claimHolder } from './release-claim'
import { openClaims } from './stop-flow'

export type ExecuteResult =
  | { status: 'started' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string }

/** The first project that names a repository decides where the coordinator opens. */
async function readTargets(
  ports: ExecutePorts,
  projects: readonly string[]
): Promise<TargetConfig> {
  for (const project of projects) {
    const cfg = await ports.readConfig(project)
    if (cfg.repo) {
      return cfg
    }
  }
  return {}
}

async function resolveRepo(
  ports: ExecutePorts,
  models: ExecuteModels,
  projects: readonly string[]
): Promise<string | undefined> {
  const cfg = await readTargets(ports, projects)
  let repo = cfg.repo
  const missing = missingTargets(cfg)
  if (missing.length > 0) {
    const answer = await ports.askTargets(missing, projects[0])
    if (answer === null) {
      return undefined
    }
    repo = answer.repo ?? repo
    if (answer.save && repo && validTargetValue(repo) && validTargetValue(models.worker)) {
      await ports.saveConfig({ repo, model: models.worker }, projects[0])
    }
  }
  if (!repo || !validTargetValue(repo)) {
    throw new Error('Repository is required.')
  }
  return repo
}

/** Saves the chosen agents as the plan's defaults, then opens the coordinator terminal: the coordinator creates its Run and dispatches every step with `--run`. Failures come back as a result. */
export async function executePlan(
  planId: string,
  ports: ExecutePorts,
  models: ExecuteModels,
  saved: PlanAgents,
  /** The project folders of the plan's tasks, else the page's default folder. */
  projects: readonly string[]
): Promise<ExecuteResult> {
  try {
    const instructions = toInstructions(
      await ports.run<unknown>(['instructions', planId, '--json'], { quiet: true })
    )
    const steps = dispatchSteps(instructions)
    if (steps.length === 0 && coordinatorSteps(instructions).length === 0) {
      return {
        status: 'failed',
        message: translate('planner.execute.nothingToRun', 'Nothing is ready to execute.')
      }
    }
    if (instructions.stopped) {
      // The coordinator that waits for these workers is the one that records their results.
      const claims = await openClaims(planId, ports.run)
      if (claims.some((claim) => claimHolder(claim.attempt).kind !== 'person')) {
        return {
          status: 'failed',
          message: translate(
            'planner.execute.stillFinishing',
            'Some steps are still claimed by workers. If their coordinator still runs, choose Resume. If not, open each claimed step and complete it or cancel its claim, then execute the plan again.'
          )
        }
      }
    }
    if (!validTargetValue(models.worker)) {
      throw new Error('Worker model is invalid.')
    }
    const workspace = await ports.boundWorkspace(planId)
    const repo = workspace === null ? await resolveRepo(ports, models, projects) : undefined
    if (workspace === null && repo === undefined) {
      return { status: 'cancelled' }
    }
    const flags = planAgentFlags(saved, agentsOf(models))
    if (flags.length > 0) {
      await ports.run<unknown>(['plan', 'edit', planId, ...flags, '--yes'])
    }
    const target: OrcaTarget = {
      plan: planId,
      run: '',
      ...(workspace === null ? { repo } : { workspace }),
      model: models.worker,
      ...(models.effort ? { effort: models.effort } : {})
    }
    if (instructions.stopped) {
      // One that finished its last steps is idle; two would drive the same plan.
      await ports.closeCoordinators(planId)
      await ports.run<unknown>(['plan', 'resume', planId, '--yes'])
    }
    await ports.startCoordinator(
      buildCoordinatorPrompt(planId),
      target,
      models.coordinator,
      models.coordinatorEffort
    )
    return { status: 'started' }
  } catch (error) {
    return { status: 'failed', message: errorMessage(error) }
  }
}
