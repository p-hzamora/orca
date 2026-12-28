import type { OrcaModels } from './planner-channels'

/** The agent that runs a model: the one that lists it, else by the ID prefix, as the engine does. */
export function agentOfModel(models: OrcaModels | undefined, modelId: string): string | undefined {
  const listed = models?.agents.find((a) => a.models.some((m) => m.id === modelId))?.id
  if (listed) {
    return listed
  }
  if (modelId.startsWith('claude-')) {
    return 'claude'
  }
  return /^(gpt|codex)-/.test(modelId) ? 'codex' : undefined
}
