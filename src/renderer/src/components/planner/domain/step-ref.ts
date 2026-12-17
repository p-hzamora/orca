/**
 * How a step reference reads on screen: `ID@latest` when it pins the newest version, else `ID@N`.
 * Display only: workflows, tasks and every CLI call keep the exact `ID@N`.
 */
import { useCallback } from 'react'
import type { StepDefinitionEntry } from '../../../../../shared/planner/planner-types'
import { useCli } from '../lib/use-cli'

/** Anything that is not a known step's newest version (a role, a workflow) comes back unchanged. */
export function shownRef(
  ref: string,
  steps: readonly Pick<StepDefinitionEntry, 'step' | 'versions'>[]
): string {
  const [id, version] = ref.split('@')
  const entry = steps.find((e) => e.step.id === id)
  // `versions` spans both stores, so its highest is what `step latest` calls the newest.
  return entry && Number(version) === Math.max(...entry.versions) ? `${id}@latest` : ref
}

/** `shownRef` for views that do not already hold the step list. */
export function useShownRef(): (ref: string) => string {
  const steps = useCli<{ steps: StepDefinitionEntry[] }>(['step-definition', 'list']).data?.steps
  return useCallback((ref: string): string => shownRef(ref, steps ?? []), [steps])
}
