import { resolveQuickCreateLinkedWorkItemPrompt } from './linked-work-item-context'

/** The orca-planner store the Planner page reads, so a plan made by the new agent shows on its board. */
export type PlannerHandoff = { projectFolder: string }

const quote = (path: string): string => `'${path.replaceAll("'", `'\\''`)}'`

/** The first message of an agent that plans the task with orca-planner and coordinates it as orchestrator. */
export function buildPlannerHandoffPrompt(task: string, handoff: PlannerHandoff): string {
  const folder = handoff.projectFolder.replace(/\/+$/, '')
  const flags = `--store ${quote(`${folder}/.orca-planner`)} --project ${quote(folder)}`
  return [
    '/orca-planner Plan this task with orca-planner and coordinate the plan to the end as its orchestrator.',
    `Pass ${flags} right after orca-planner on every command, so the plan shows on the Orca Planner board.`,
    'Create the plan from the workflow that fits best, create your own Orca run, dispatch every ready task to Orca workers, record each outcome, resolve decisions, and repeat instructions until the plan is done.',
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
