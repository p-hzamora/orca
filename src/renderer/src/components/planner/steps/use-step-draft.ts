import { useMemo, useState } from 'react'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { emptyStep, fromStep, type StepDraft } from '../domain/step-model'
import { useUnsavedPlannerChanges } from '../lib/unsaved-changes'

export type StepDraftState = {
  draft: StepDraft
  setDraft: (draft: StepDraft) => void
  dirty: boolean
}

/**
 * The step being edited: its draft, and whether it differs from the step as opened. While it does,
 * every way out of the planner asks before discarding it.
 */
export function useStepDraft(entry: StepDefinitionEntry | null): StepDraftState {
  const [draft, setDraft] = useState<StepDraft>(() => (entry ? fromStep(entry.step) : emptyStep()))
  const [initial] = useState(draft)
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(initial), [draft, initial])
  useUnsavedPlannerChanges(dirty)
  return { draft, setDraft, dirty }
}
