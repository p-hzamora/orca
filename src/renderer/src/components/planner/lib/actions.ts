import type { RunOptions } from '../../../../../shared/planner/planner-types'
import { run, toCliError } from './planner-client'
import { toastError, toastOk } from './toasts'

/** Run a write and show its outcome. Resolves with the result, or undefined when it failed. */
export async function perform<T>(
  args: string[],
  done: string,
  options?: RunOptions
): Promise<T | undefined> {
  try {
    const result = await run<T>(args, options)
    toastOk(done)
    return result
  } catch (error) {
    toastError(toCliError(error))
    return undefined
  }
}
