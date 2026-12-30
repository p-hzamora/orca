import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { CliError, Worker } from '#shared/planner/planner-types'
import { OrcaStopAdapter } from '../lib/orca'
import { run, toCliError } from '../lib/planner-client'
import { toastOk } from '../lib/toasts'
import { nextAssignment, openAttempt, type Card } from './board'
import { checkArgs, outputArgs, type EvidenceInput } from './evidence'
import { cancelClaim, releaseArgs } from './release-claim'

export type StepActions = {
  readonly pending: string | null
  readonly error: CliError | undefined
  claim(options: { worker: string }): Promise<boolean>
  complete(options: {
    evidence: readonly EvidenceInput[]
    checks: readonly string[]
  }): Promise<boolean>
  fail(options: { reason: string }): Promise<boolean>
  retry(): Promise<boolean>
  /** Cancels the claim, stopping its Orca worker first when it has one. */
  release(): Promise<boolean>
  /** Cancels the claim of a worker that Orca cannot stop; the person says that none runs. */
  releaseUnstopped(): Promise<boolean>
  approve(): Promise<boolean>
  decide(options: { choice: string; reason: string }): Promise<boolean>
  /** Choose who runs the step in this plan; null goes back to the workflow's. */
  model(worker: Worker | null): Promise<boolean>
  loadBrief(): Promise<string>
}

/** The write commands of one card. Errors stay inline in the drawer; success is a toast. */
export function useStepActions(options: {
  task: string
  card: Card
  onChanged: () => Promise<void>
}): StepActions {
  const { task, card, onChanged } = options
  const t = useTranslate()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<CliError | undefined>(undefined)

  const perform = async (
    name: string,
    work: () => Promise<unknown>,
    done: string
  ): Promise<boolean> => {
    setPending(name)
    setError(undefined)
    try {
      await work()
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

  const act = (name: string, args: string[], done: string): Promise<boolean> =>
    perform(name, () => run([...args, '--yes']), done)

  const key = card.key
  const step = card.type === 'step' ? card.step : undefined
  const open = step ? openAttempt(step) : undefined
  const last = step?.attempts.at(-1)

  const needStep = (): never => {
    throw new Error('This action needs a step.')
  }

  return {
    pending,
    error,
    claim: ({ worker }) =>
      step
        ? act(
            'claim',
            ['step', 'claim', task, key, nextAssignment(key, step), '--worker', worker],
            t('planner.drawer.claimed', 'Claimed {{value0}}', { value0: key })
          )
        : needStep(),
    complete: ({ evidence, checks }) =>
      open
        ? act(
            'complete',
            [
              'step',
              'complete',
              task,
              key,
              open.assignment,
              ...outputArgs(evidence),
              ...checkArgs(checks)
            ],
            t('planner.drawer.completed', 'Completed {{value0}}', { value0: key })
          )
        : needStep(),
    fail: ({ reason }) =>
      open
        ? act(
            'fail',
            ['step', 'fail', task, key, open.assignment, reason.trim()],
            t('planner.drawer.failedRecorded', 'Recorded the failure of {{value0}}', {
              value0: key
            })
          )
        : needStep(),
    retry: () =>
      last
        ? act(
            'retry',
            ['step', 'retry', task, key, last.assignment],
            t('planner.drawer.released', 'Released {{value0}} for another attempt', { value0: key })
          )
        : needStep(),
    release: () =>
      open
        ? perform(
            'release',
            () => cancelClaim({ task, step: key, attempt: open }, { run, ...OrcaStopAdapter }),
            t('planner.drawer.claimCancelled', 'Cancelled the claim of {{value0}}', { value0: key })
          )
        : needStep(),
    releaseUnstopped: () =>
      open
        ? perform(
            'release',
            () => run(releaseArgs({ task, step: key, assignment: open.assignment }, true)),
            t('planner.drawer.claimCancelled', 'Cancelled the claim of {{value0}}', { value0: key })
          )
        : needStep(),
    approve: () =>
      act(
        'approve',
        ['decision', 'resolve', task, key, 'approved'],
        t('planner.drawer.approved', 'Approved {{value0}}', { value0: key })
      ),
    decide: ({ choice, reason }) =>
      act(
        'decide',
        [
          'decision',
          'resolve',
          task,
          key,
          choice,
          ...(reason.trim() ? ['--reason', reason.trim()] : [])
        ],
        t('planner.drawer.chose', 'Chose {{value0}}', { value0: choice })
      ),
    model: (worker) =>
      act(
        'model',
        [
          'step',
          'agent',
          task,
          key,
          '--model',
          worker?.model ?? '',
          '--effort',
          worker?.effort ?? ''
        ],
        t('planner.drawer.modelSaved', 'Changed the model of {{value0}} in this plan', {
          value0: key
        })
      ),
    loadBrief: async () => {
      setError(undefined)
      try {
        const reply = await run<{ content: string }>([
          card.type === 'step' ? 'step' : 'decision',
          'brief',
          task,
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
