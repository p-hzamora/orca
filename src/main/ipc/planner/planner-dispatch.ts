/** The agent-session parameters of a coordinator start. */
import type { AgentLaunchPreferences } from '#shared/agent-session/lifecycle/operations/agent-session-host-authority'

export function coordinatorSession(
  prompt: string,
  /** An Orca worktree selector: `id:` or `path:`. */
  worktree: string,
  { model, effort }: { model: string; effort: string | undefined },
  agent: string,
  clientOperationId: string
): Record<string, unknown> {
  const launchPreferences: AgentLaunchPreferences = { model, ...(effort ? { effort } : {}) }
  return {
    clientOperationId,
    worktree,
    agent,
    prompt,
    launchPreferences,
    presentation: 'background'
  }
}
