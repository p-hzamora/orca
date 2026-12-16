import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type { PlannerHandoff } from '@/lib/work-items/planner-handoff-prompt'
import { run, toCliError } from './planner-client'
import { refreshProgramBindings } from './program-bindings'

// orca-planner's ID rule for plans and programs.
const PROGRAM_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/

export function isProgramId(value: string): boolean {
  return PROGRAM_ID.test(value)
}

/** A program ID from free text: lower case, words joined by dashes, at most 64 characters. */
export function programIdFrom(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .slice(0, 64)
    .replace(/[-._]+$/, '')
}

/**
 * Before the workspace exists: points the Planner at the chosen project folder, so the board and
 * the agent share one plan store, and creates the empty program. Throws the CLI's error.
 */
export async function preparePlannerProgram(handoff: PlannerHandoff): Promise<void> {
  const settings = await window.api.planner.settings.get()
  if (settings.projectFolder !== handoff.projectFolder) {
    await window.api.planner.settings.set({ projectFolder: handoff.projectFolder })
  }
  await run([
    'program',
    'create',
    handoff.programId,
    handoff.hitl ? '--hitl' : '--no-hitl',
    '--yes'
  ])
}

/** Once the workspace exists: records it as the program's coordinator workspace. */
export async function bindPlannerProgram(
  handoff: PlannerHandoff,
  worktreeId: string
): Promise<void> {
  await run(['program', 'bind', handoff.programId, '--workspace', worktreeId, '--yes'])
  await refreshProgramBindings()
}

/** A worktree-created callback that also binds the program; a failed bind is a toast, not a failed create. */
function bindPlannerProgramOnCreate(
  handoff: PlannerHandoff,
  onCreated: (creationId: string) => void
): (creationId: string, worktreeId: string) => void {
  return (creationId, worktreeId) => {
    onCreated(creationId)
    bindPlannerProgram(handoff, worktreeId).catch((error: unknown) =>
      toast.error(
        translate(
          'components.newWorkspace.plannerHandoff.bindFailed',
          'Could not bind plan {{value0}} to the workspace: {{value1}}',
          { value0: handoff.programId, value1: toCliError(error).message }
        )
      )
    )
  }
}

/**
 * For a create with "Plan with Planner": creates the program now and returns the callback that binds
 * it once the workspace exists. Without a handoff, returns `onCreated` unchanged.
 */
export async function withPlannerProgram(
  handoff: PlannerHandoff | null | undefined,
  onCreated: (creationId: string) => void
): Promise<(creationId: string, worktreeId: string) => void> {
  if (!handoff) {
    return onCreated
  }
  await preparePlannerProgram(handoff)
  return bindPlannerProgramOnCreate(handoff, onCreated)
}
