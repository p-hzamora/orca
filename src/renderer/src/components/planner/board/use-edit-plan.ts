import { useCallback, useEffect, useRef, useState } from 'react'
import type { PlanEditRefusal, PlanEditResult } from '../../../../../shared/planner/plan-edit'
import type { PlanSummary } from '../../../../../shared/planner/plan-list'
import { run } from '../lib/planner-client'
import type { Run } from './delete-plan-flow'
import { buildPlanEditArgv, editPlan, type EditPlanView, type PlanDraft } from './edit-plan-flow'

const DEFAULT_PORTS: { run: Run } = { run }

/** The draft fields and the submit phase of the Edit plan dialog. */
export function useEditPlan(
  plan: Pick<PlanSummary, 'plan_id' | 'name' | 'description' | 'hitl'>,
  handlers: {
    onSaved: (result: PlanEditResult) => void
    onRefused: (refusal: PlanEditRefusal) => void
    onNoChange: () => void
  },
  ports: { run: Run } = DEFAULT_PORTS
): {
  view: EditPlanView
  draft: PlanDraft
  setName: (value: string) => void
  setDescription: (value: string) => void
  setHitl: (value: boolean) => void
  submit: () => void
} {
  const [draft, setDraft] = useState<PlanDraft>({
    name: plan.name ?? '',
    description: plan.description ?? '',
    hitl: plan.hitl
  })
  const [view, setView] = useState<EditPlanView>({ phase: 'editing' })
  const { onSaved, onRefused, onNoChange } = handlers
  // A result that lands after the dialog closed must not run its handlers.
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])

  const change = useCallback((patch: Partial<PlanDraft>): void => {
    setDraft((current) => ({ ...current, ...patch }))
    setView((current) => (current.phase === 'saving' ? current : { phase: 'editing' }))
  }, [])
  const setName = useCallback((value: string): void => change({ name: value }), [change])
  const setDescription = useCallback(
    (value: string): void => change({ description: value }),
    [change]
  )
  const setHitl = useCallback((value: boolean): void => change({ hitl: value }), [change])

  const submit = useCallback((): void => {
    if (buildPlanEditArgv(plan, draft) === null) {
      onNoChange()
      return
    }
    setView({ phase: 'saving' })
    void editPlan(plan, draft, ports).then((outcome) => {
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
  }, [plan, draft, ports, onSaved, onRefused, onNoChange])

  return { view, draft, setName, setDescription, setHitl, submit }
}
