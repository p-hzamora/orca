import { resolveQuickCreateLinkedWorkItemPrompt } from './linked-work-item-context'

/**
 * The plan the new workspace coordinates: an empty orca-planner plan in the store of
 * `projectFolder` (the folder the Planner board reads), bound to the workspace once it exists.
 */
export type PlannerHandoff = { projectFolder: string; planId: string; hitl: boolean }

const quote = (path: string): string => `'${path.replaceAll("'", `'\\''`)}'`

/** The first message of the agent that coordinates the workspace's plan. */
export function buildPlannerHandoffPrompt(task: string, handoff: PlannerHandoff): string {
  const folder = handoff.projectFolder.replace(/\/+$/, '')
  const flags = `--store ${quote(`${folder}/.orca-planner`)} --project ${quote(folder)}`
  const id = handoff.planId
  return [
    `/orca-planner You coordinate plan ${id}, which is bound to this workspace and starts empty.`,
    `Pass ${flags} right after orca-planner on every command, so the plan shows on the Orca Planner board.`,
    `Turn the request below into the plan's first task with \`task create --plan ${id} TASK_ID REQUEST_FILE --workflow WORKFLOW\` (or write a plan file and run \`plan compile\`) and the workflow that fits best, then drive the plan with \`instructions ${id}\`: dispatch every ready step to Orca workers (with several unfinished tasks, give each its own worktree with \`orca start --task TASK\` instead), record each outcome, and resolve decisions until the plan is done.`,
    `Later requests in this chat become new tasks of the same plan.`,
    '',
    'Task:',
    task
  ].join('\n')
}

/** Like the linked work item prompt, but hands the task to orca-planner and submits it at once. */
export function resolveComposerAgentPrompt(
  linkedWorkItem: Parameters<typeof resolveQuickCreateLinkedWorkItemPrompt>[0],
  note: string,
  planner: PlannerHandoff | undefined,
  typedPrompt = ''
): { prompt: string; draftPrompt: string | null } {
  const base = resolveQuickCreateLinkedWorkItemPrompt(linkedWorkItem, note, typedPrompt)
  // Without a linked item the base prompt leaves out the note, which here is the request.
  const task = (base.draftPrompt ?? (base.prompt || note)).trim()
  if (!planner || !task) {
    return base
  }
  return { prompt: buildPlannerHandoffPrompt(task, planner), draftPrompt: null }
}
