import { useCallback, useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '../../../../../shared/planner/planner-types'
import type { TaskEditRefusal } from '../../../../../shared/planner/task-edit'
import { run } from '../lib/planner-client'
import type { Run } from './delete-plan-flow'
import { editTask } from './edit-task-flow'

export type EditGate = { state: 'open' } | { state: 'refused'; message: string }

const DEFAULT_PORTS: { run: Run } = { run }

/** Steps that left `pending`: the local fact that work started. */
function startedSignature(task: Task | undefined): string {
  if (!task) {
    return ''
  }
  return Object.entries(task.steps)
    .filter(([, step]) => step.status !== 'pending')
    .map(([key, step]) => `${key}:${step.status}`)
    .join(',')
}

/**
 * Whether Edit task is allowed, with the CLI's own reason when it is not. Once work started, one no-op
 * `task edit` with the current request asks the CLI for its refusal; a compiled plan only shows up when
 * a real attempt is refused (`remember`).
 */
export function useEditGate(
  task: Task | undefined,
  ports: { run: Run } = DEFAULT_PORTS
): { gate: EditGate; remember: (refusal: TaskEditRefusal) => void } {
  const t = useTranslate()
  const started = startedSignature(task)
  const key = task ? `${task.id}|${started}` : ''
  const [found, setFound] = useState<{ key: string; message: string } | null>(null)
  const id = task?.id
  const request = task?.request

  useEffect(() => {
    if (id === undefined || request === undefined || started === '') {
      return
    }
    let live = true
    const probeKey = `${id}|${started}`
    void editTask(id, request, ports).then((outcome) => {
      if (!live) {
        return
      }
      if (outcome.status === 'refused') {
        setFound({ key: probeKey, message: outcome.refusal.message })
      } else if (outcome.status === 'failed') {
        setFound({
          key: probeKey,
          message: t('planner.board.editStarted', 'Work already started on this task.')
        })
      }
    })
    return () => {
      live = false
    }
  }, [id, request, started, ports, t])

  const remember = useCallback(
    (refusal: TaskEditRefusal): void => setFound({ key, message: refusal.message }),
    [key]
  )
  const gate: EditGate =
    found !== null && found.key === key
      ? { state: 'refused', message: found.message }
      : { state: 'open' }
  return { gate, remember }
}
