import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { CliError } from '../../../../../shared/planner/planner-types'
import { run, toCliError } from '../lib/planner-client'
import { toastOk } from '../lib/toasts'
import { nextAssignment, openAttempt, type Card } from './board'
import { checkArgs, outputArgs, type EvidenceInput } from './evidence'

export type TaskActions = {
  readonly pending: string | null
  readonly error: CliError | undefined
  claim(options: { worker: string }): Promise<boolean>
  complete(options: {
    evidence: readonly EvidenceInput[]
    checks: readonly string[]
  }): Promise<boolean>
  fail(options: { reason: string }): Promise<boolean>
  retry(): Promise<boolean>
  approve(): Promise<boolean>
  decide(options: { choice: string; reason: string }): Promise<boolean>
  loadBrief(): Promise<string>
}

/** The write commands of one card. Errors stay inline in the drawer; success is a toast. */
export function useTaskActions(options: {
  plan: string
  card: Card
  onChanged: () => Promise<void>
}): TaskActions {
  const { plan, card, onChanged } = options
  const t = useTranslate()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<CliError | undefined>(undefined)

  const act = async (name: string, args: string[], done: string): Promise<boolean> => {
    setPending(name)
    setError(undefined)
    try {
      await run([...args, '--yes'])
    } catch (failure) {
      setError(toCliError(failure))
      setPending(null)
      return false
    }
    toastOk(done)
    // A failed refetch is not an action failure; polling catches up.
    await onChanged().catch(() => undefined)
    setPending(null)
    return true
  }

  const key = card.key
  const task = card.type === 'task' ? card.task : undefined
  const open = task ? openAttempt(task) : undefined
  const last = task?.attempts.at(-1)

  const needTask = (): never => {
    throw new Error('This action needs a task.')
  }

  return {
    pending,
    error,
    claim: ({ worker }) =>
      task
        ? act(
            'claim',
            ['task', 'claim', plan, key, nextAssignment(key, task), '--worker', worker],
            t('planner.drawer.claimed', 'Claimed {{value0}}', { value0: key })
          )
        : needTask(),
    complete: ({ evidence, checks }) =>
      open
        ? act(
            'complete',
            [
              'task',
              'complete',
              plan,
              key,
              open.assignment,
              ...outputArgs(evidence),
              ...checkArgs(checks)
            ],
            t('planner.drawer.completed', 'Completed {{value0}}', { value0: key })
          )
        : needTask(),
    fail: ({ reason }) =>
      open
        ? act(
            'fail',
            ['task', 'fail', plan, key, open.assignment, reason.trim()],
            t('planner.drawer.failedRecorded', 'Recorded the failure of {{value0}}', {
              value0: key
            })
          )
        : needTask(),
    retry: () =>
      last
        ? act(
            'retry',
            ['task', 'retry', plan, key, last.assignment],
            t('planner.drawer.released', 'Released {{value0}} for another attempt', { value0: key })
          )
        : needTask(),
    approve: () =>
      act(
        'approve',
        ['decision', 'resolve', plan, key, 'approved'],
        t('planner.drawer.approved', 'Approved {{value0}}', { value0: key })
      ),
    decide: ({ choice, reason }) =>
      act(
        'decide',
        [
          'decision',
          'resolve',
          plan,
          key,
          choice,
          ...(reason.trim() ? ['--reason', reason.trim()] : [])
        ],
        t('planner.drawer.chose', 'Chose {{value0}}', { value0: choice })
      ),
    loadBrief: async () => {
      setError(undefined)
      try {
        const reply = await run<{ content: string }>([
          card.type === 'task' ? 'task' : 'decision',
          'brief',
          plan,
          key
        ])
        return reply.content
      } catch (failure) {
        setError(toCliError(failure))
        return t('planner.drawer.briefUnavailable', 'The brief is not available yet.')
      }
    }
  }
}
