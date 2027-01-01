import { useCallback, useState } from 'react'
import type { Task } from '#shared/planner/planner-types'
import type { TaskEditRefusal } from '#shared/planner/task-edit'

export type EditGate = { state: 'open' } | { state: 'refused'; message: string }

/** Steps that left `pending`: a change in them invalidates a remembered refusal. */
function startedSignature(task: Task | undefined): string {
  if (!task) {
    return ''
  }
  return Object.entries(task.steps)
    .filter(([, step]) => step.status !== 'pending')
    .map(([key, step]) => `${key}:${step.status}`)
    .join(',')
}

/** Edit task is open until a real `task edit` is refused; then the CLI's own reason is shown. A probe edit could write on stale data, so none is sent. */
export function useEditGate(task: Task | undefined): {
  gate: EditGate
  remember: (refusal: TaskEditRefusal) => void
} {
  const key = task ? `${task.id}|${startedSignature(task)}` : ''
  const [found, setFound] = useState<{ key: string; message: string } | null>(null)
  const remember = useCallback(
    (refusal: TaskEditRefusal): void => {
      // An invalid draft can be corrected, so only a refusal of any edit blocks the button.
      if (refusal.kind === 'started' || refusal.kind === 'sealed') {
        setFound({ key, message: refusal.message })
      }
    },
    [key]
  )
  const gate: EditGate =
    found !== null && found.key === key
      ? { state: 'refused', message: found.message }
      : { state: 'open' }
  return { gate, remember }
}
