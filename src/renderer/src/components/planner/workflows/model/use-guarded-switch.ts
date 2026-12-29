import { guardPlannerLeave, useUnsavedPlannerChanges } from '../../lib/unsaved-changes'
import type { EditorDoc } from './use-editor-doc'

/** Opens another workflow or version, asking first when the draft has unsaved changes. */
export function useGuardedSwitch(
  { dirty, setDirty, setIssues }: Pick<EditorDoc, 'dirty' | 'setDirty' | 'setIssues'>,
  setSelected: (id: string | null) => void,
  to: { onSwitch: (id: string, version?: number) => void; onPickVersion: (v: number) => void }
): { switchTo: (id: string, version?: number) => void; pickVersion: (v: number) => void } {
  useUnsavedPlannerChanges(dirty)
  const switchTo = (id: string, version?: number): void =>
    guardPlannerLeave(() => {
      setDirty(false)
      setSelected(null)
      setIssues(null)
      to.onSwitch(id, version)
    })
  const pickVersion = (v: number): void =>
    guardPlannerLeave(() => {
      setDirty(false)
      to.onPickVersion(v)
    })
  return { switchTo, pickVersion }
}
