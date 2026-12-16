import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { run } from './planner-client'
import { readProgramBindings } from './program-bindings'

type ProgramProgress = { order?: unknown; done?: unknown }

/** A program is running while it has plans and they are not all done; an empty one runs nothing. */
async function isRunning(program: string): Promise<boolean> {
  try {
    const shown = await run<ProgramProgress>(['program', 'show', program], { quiet: true })
    return Array.isArray(shown.order) && shown.order.length > 0 && shown.done !== true
  } catch {
    // Without a readable program (CLI missing, store moved) nothing proves it runs.
    return false
  }
}

/** Synchronous: whether any of these workspaces is bound to a program, so the async check is worth it. */
export function isPlannerProgramWorkspace(worktreeIds: readonly string[]): boolean {
  return readProgramBindings().some((binding) => worktreeIds.includes(binding.worktree))
}

/**
 * Refuses deleting workspaces that coordinate a running Planner program: their coordinator and
 * workers would lose the workspace mid-plan. True, with a toast naming them, when it refused.
 */
export async function refusePlannerProgramDelete(worktreeIds: readonly string[]): Promise<boolean> {
  const bound = readProgramBindings().filter((binding) => worktreeIds.includes(binding.worktree))
  const running = (
    await Promise.all(bound.map(async (b) => ((await isRunning(b.program)) ? b.program : null)))
  ).filter((program) => program !== null)
  if (running.length === 0) {
    return false
  }
  toast.error(
    translate('planner.deleteGuard.title', 'This workspace is still running plan {{value0}}', {
      value0: running.join(', ')
    }),
    {
      description: translate(
        'planner.deleteGuard.body',
        'Finish or delete its plans on the Planner board, then delete the workspace.'
      )
    }
  )
  return true
}
