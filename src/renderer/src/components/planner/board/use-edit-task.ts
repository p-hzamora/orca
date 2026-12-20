import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskEditRefusal, TaskEditResult } from '../../../../../shared/planner/task-edit'
import { run } from '../lib/planner-client'
import type { Run } from './delete-plan-flow'
import { editTask } from './edit-task-flow'
import type { EditTaskView } from './edit-task-view'

const DEFAULT_PORTS: { run: Run } = { run }

/** The draft request and the submit phase of the Edit task dialog. */
export function useEditTask(
  task: { id: string; request: string; project?: string },
  handlers: {
    onSaved: (result: TaskEditResult) => void
    onRefused: (refusal: TaskEditRefusal) => void
  },
  ports: { run: Run } = DEFAULT_PORTS
): {
  view: EditTaskView
  draft: string
  setDraft: (value: string) => void
  project: string
  setProject: (value: string) => void
  submit: () => void
} {
  const t = useTranslate()
  const [draft, setDraftText] = useState(task.request)
  const [project, setProject] = useState(task.project ?? '')
  const [view, setView] = useState<EditTaskView>({ phase: 'editing' })
  const { onSaved, onRefused } = handlers
  // A result that lands after the dialog closed must not run its handlers.
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  const setDraft = useCallback((value: string): void => {
    setDraftText(value)
    setView((current) => (current.phase === 'saving' ? current : { phase: 'editing' }))
  }, [])

  const submit = useCallback((): void => {
    if (draft.trim() === '') {
      setView({
        phase: 'editing',
        invalid: t('planner.board.editEmpty', 'Describe the request.')
      })
      return
    }
    setView({ phase: 'saving' })
    void editTask(
      task.id,
      draft,
      ports,
      project !== '' && project !== task.project ? project : undefined
    ).then((outcome) => {
      if (!live.current) {
        return
      }
      if (outcome.status === 'saved') {
        onSaved(outcome.result)
      } else if (outcome.status === 'refused') {
        setView({ phase: 'refused', refusal: outcome.refusal })
        onRefused(outcome.refusal)
      } else {
        setView({ phase: 'failed', error: outcome.error })
      }
    })
  }, [draft, project, task.id, task.project, ports, t, onSaved, onRefused])

  return { view, draft, setDraft, project, setProject, submit }
}
