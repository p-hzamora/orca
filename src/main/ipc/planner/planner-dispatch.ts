/** The agent-session parameters of a coordinator start. */
import type { AgentLaunchPreferences } from '#shared/agent-session/lifecycle/operations/agent-session-host-authority'
import type { OrcaTarget } from '#shared/planner/planner-ports'

export function coordinatorSession(
  prompt: string,
  target: OrcaTarget,
  { model, effort }: { model: string; effort: string | undefined },
  agent: string,
  clientOperationId: string
): Record<string, unknown> {
  const launchPreferences: AgentLaunchPreferences = { model, ...(effort ? { effort } : {}) }
  return {
    clientOperationId,
    worktree: `path:${target.repo}`,
    agent,
    prompt,
    launchPreferences,
    presentation: 'background'
  }
}
