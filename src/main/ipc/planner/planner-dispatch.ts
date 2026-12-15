/** Pure helpers for the coordinator worker start: which agent runs a model, and the worker-start parameters. */
import type { OrcaModels } from '../../../shared/planner/planner-channels'
import type { OrcaTarget } from '../../../shared/planner/planner-ports'

export function agentOfModel(models: OrcaModels, model: string): string | undefined {
  return models.agents.find((a) => a.models.some((m) => m.id === model))?.id
}

export function workerSpec(
  prompt: string,
  target: OrcaTarget,
  model: string,
  agent: string
): Record<string, unknown> {
  return {
    spec: prompt,
    run: target.run,
    repo: target.repo,
    worktree: 'current',
    agent,
    model
  }
}
