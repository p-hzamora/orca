import { withPlannerPlan } from '@/components/planner'
import { resolveComposerAgentPrompt } from '@/lib/work-items/planner-handoff-prompt'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { QuickSubmitOptions } from './quick-creation-request'

type QuickPlannerLaunch = ReturnType<typeof resolveComposerAgentPrompt> & {
  onWorktreeCreated: ((creationId: string, worktreeId: string) => void) | undefined
}

/**
 * The agent prompt and worktree-created callback of a quick create. With "Plan with Planner" the
 * plan is created now, before the workspace, so a refused ID stops the create with its error.
 */
export async function prepareQuickPlanner(
  agent: TuiAgent | null,
  linkedWorkItem: Parameters<typeof resolveComposerAgentPrompt>[0],
  note: string,
  options: QuickSubmitOptions | undefined
): Promise<QuickPlannerLaunch> {
  const linked = agent === null ? null : linkedWorkItem
  const prompt = resolveComposerAgentPrompt(linked, note, options?.planner)
  return { ...prompt, onWorktreeCreated: await withPlannerPlan(agent && options?.planner) }
}
