/** Pure helpers for the coordinator start: which agent runs a model, and the agent-session parameters. */
import type { OrcaModels } from '../../../shared/planner/planner-channels'
import type { OrcaTarget } from '../../../shared/planner/planner-ports'

export function agentOfModel(models: OrcaModels, model: string): string | undefined {
  return models.agents.find((a) => a.models.some((m) => m.id === model))?.id
}

export function coordinatorSession(
  prompt: string,
  target: OrcaTarget,
  model: string,
  agent: string,
  clientOperationId: string
): Record<string, unknown> {
  return {
    clientOperationId,
    worktree: `path:${target.repo}`,
    agent,
    prompt,
    launchPreferences: { model },
    presentation: 'background'
  }
}
