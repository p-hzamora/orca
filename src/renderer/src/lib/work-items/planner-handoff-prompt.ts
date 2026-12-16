import { resolveQuickCreateLinkedWorkItemPrompt } from './linked-work-item-context'

/**
 * The program the new workspace coordinates: an empty orca-planner program in the store of
 * `projectFolder` (the folder the Planner board reads), bound to the workspace once it exists.
 */
export type PlannerHandoff = { projectFolder: string; programId: string; hitl: boolean }

const quote = (path: string): string => `'${path.replaceAll("'", `'\\''`)}'`

/** The first message of the agent that coordinates the workspace's program. */
export function buildPlannerHandoffPrompt(task: string, handoff: PlannerHandoff): string {
  const folder = handoff.projectFolder.replace(/\/+$/, '')
  const flags = `--store ${quote(`${folder}/.orca-planner`)} --project ${quote(folder)}`
  const id = handoff.programId
  return [
    `/orca-planner You coordinate program ${id}, which is bound to this workspace and starts empty.`,
    `Pass ${flags} right after orca-planner on every command, so the program shows on the Orca Planner board.`,
    `Turn the task below into the program's first plan with \`program add ${id} PLAN_ID REQUEST_FILE\` and the workflow that fits best, then drive it with \`instructions --program ${id}\`: dispatch every ready task to Orca workers, record each outcome, and resolve decisions until the plan is done.`,
    `Later requests in this chat become new plans of the same program.`,
    '',
    'Task:',
    task
  ].join('\n')
}

/** Like the linked work item prompt, but hands the task to orca-planner and submits it at once. */
export function resolveComposerAgentPrompt(
  linkedWorkItem: Parameters<typeof resolveQuickCreateLinkedWorkItemPrompt>[0],
  note: string,
  planner: PlannerHandoff | undefined
): { prompt: string; draftPrompt: string | null } {
  const base = resolveQuickCreateLinkedWorkItemPrompt(linkedWorkItem, note)
  const task = (base.draftPrompt ?? base.prompt).trim()
  if (!planner || !task) {
    return base
  }
  return { prompt: buildPlannerHandoffPrompt(task, planner), draftPrompt: null }
}
