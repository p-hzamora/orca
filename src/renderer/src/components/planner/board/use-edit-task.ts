import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { Task } from '#shared/planner/planner-types'
import type { TaskEditRefusal, TaskEditResult } from '#shared/planner/task-edit'
import { sameTicket } from '#shared/planner/request-ticket'
import { run } from '../lib/planner-client'
import { useTaskRepo } from '../lib/use-task-repo'
import type { Run } from './delete-plan-flow'
import { editTask } from './edit-task-flow'
import type { EditTaskView } from './edit-task-view'
import { useTaskWiring, type TaskWiring } from './use-task-wiring'
import { useTicketDraft, type TicketDraft } from './tickets/use-ticket-draft'

const DEFAULT_PORTS: { run: Run } = { run }

/** The draft of the task and the submit phase of the Edit task dialog. */
export function useEditTask(
  task: Pick<Task, 'id' | 'plan_id' | 'request' | 'ticket' | 'project'>,
  handlers: {
    onSaved: (result: TaskEditResult) => void
    onRefused: (refusal: TaskEditRefusal) => void
  },
  ports: { run: Run } = DEFAULT_PORTS
): {
  view: EditTaskView
  draft: TicketDraft
  repo: ReturnType<typeof useTaskRepo>
  wiring: TaskWiring
  submit: () => void
} {
  const t = useTranslate()
  const repo = useTaskRepo(task.project ?? null)
  const initialTicket = task.ticket ?? null
  const ticketDraft = useTicketDraft({ ticket: initialTicket, request: task.request }, repo)
  const { request, ticket } = ticketDraft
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

  const startOver = (): void =>
    setView((current) => (current.phase === 'saving' ? current : { phase: 'editing' }))

  const wiring = useTaskWiring(task, startOver)

  const submit = (): void => {
    if (request.trim() === '') {
      setView({
        phase: 'editing',
        invalid: t('planner.board.editEmpty', 'Describe the request.')
      })
      return
    }
    const invalidLinks = wiring.problem()
    if (invalidLinks) {
      setView({ phase: 'editing', invalidLinks })
      return
    }
    setView({ phase: 'saving' })
    void editTask(
      task.id,
      request,
      sameTicket(ticket, initialTicket) ? undefined : ticket,
      wiring.args(),
      ports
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
  }

  // An edit after a refusal or failure starts over; its message was about the old text.
  const draft: TicketDraft = {
    ...ticketDraft,
    setNotes: (notes) => {
      ticketDraft.setNotes(notes)
      startOver()
    }
  }
  return { view, draft, repo, wiring, submit }
}
