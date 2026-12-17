import { useCallback, useEffect, useReducer, useRef } from 'react'
import type { PlanDeleteCounts } from '../../../../../shared/planner/plan-delete'
import { run } from '../lib/planner-client'
import {
  deletePlan,
  previewDeletePlan,
  type DeletePlanOutcome,
  type DeletePlanStep,
  type Run
} from './delete-plan-flow'
import type { DeletePlanView } from './delete-plan-view'

type State = { view: DeletePlanView; force: boolean }
type Action =
  | { type: 'previewing'; force: boolean }
  | { type: 'previewed'; step: DeletePlanStep; force: boolean }
  | { type: 'deleting' }
  | { type: 'settled'; outcome: Exclude<DeletePlanOutcome, { status: 'deleted' }> }

const DEFAULT_PORTS: { run: Run } = { run }
const INITIAL: State = { view: { phase: 'loading' }, force: false }

function reduce(state: State, action: Action): State {
  switch (action.type) {
    case 'previewing':
      return { view: { phase: 'loading' }, force: action.force }
    case 'previewed': {
      const { step, force } = action
      if (step.status === 'preview') {
        return { view: { phase: 'confirm', counts: step.counts, forced: force }, force }
      }
      return step.status === 'refused'
        ? { view: { phase: 'refused', refusal: step.refusal }, force: false }
        : { view: { phase: 'failed', error: step.error }, force: false }
    }
    case 'deleting':
      return { view: { phase: 'deleting', forced: state.force }, force: state.force }
    case 'settled':
      return action.outcome.status === 'refused'
        ? { view: { phase: 'refused', refusal: action.outcome.refusal }, force: false }
        : { view: { phase: 'failed', error: action.outcome.error }, force: false }
  }
}

/**
 * The dialog's state machine: dry run on open, confirm, and `--force` only after a refusal and a
 * second dry run with `--force` that the person confirms again.
 */
export function useDeletePlan(
  planId: string,
  open: boolean,
  onDeleted: (counts: PlanDeleteCounts) => void,
  ports: { run: Run } = DEFAULT_PORTS
): { view: DeletePlanView; confirm: () => void; force: () => void; cancel: () => void } {
  const [state, dispatch] = useReducer(reduce, INITIAL)
  // A response from an earlier open or step must not land after the dialog moved on.
  const ticket = useRef(0)

  const preview = useCallback(
    (force: boolean): void => {
      const mine = ++ticket.current
      dispatch({ type: 'previewing', force })
      void previewDeletePlan(planId, force, ports).then((step) => {
        if (ticket.current === mine) {
          dispatch({ type: 'previewed', step, force })
        }
      })
    },
    [planId, ports]
  )

  useEffect(() => {
    if (!open) {
      return
    }
    preview(false)
  }, [open, preview])

  // Closing or unmounting invalidates every response still in flight.
  useEffect(() => {
    const counter = ticket
    return () => {
      counter.current++
    }
  }, [open, planId])

  const confirm = useCallback((): void => {
    if (state.view.phase !== 'confirm') {
      return
    }
    const mine = ++ticket.current
    const forced = state.view.forced
    dispatch({ type: 'deleting' })
    void deletePlan(planId, forced, ports).then((outcome) => {
      if (ticket.current !== mine) {
        return
      }
      if (outcome.status === 'deleted') {
        onDeleted(outcome.counts)
      } else {
        dispatch({ type: 'settled', outcome })
      }
    })
  }, [state.view, planId, ports, onDeleted])

  const force = useCallback((): void => {
    if (state.view.phase === 'refused' && state.view.refusal.kind === 'forceable') {
      preview(true)
    }
  }, [state.view, preview])

  const cancel = useCallback((): void => {
    ticket.current++
  }, [])

  return { view: state.view, confirm, force, cancel }
}
