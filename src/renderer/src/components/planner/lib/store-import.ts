import { useEffect, useReducer, useRef } from 'react'
import type { StoreImportResult } from '../../../../../shared/planner/planner-channels'
import type { CliError } from '../../../../../shared/planner/planner-types'

export type StoreImportState =
  | { kind: 'idle' }
  | { kind: 'picking' }
  | { kind: 'previewing' }
  | { kind: 'preview'; result: StoreImportResult }
  | { kind: 'applying'; result: StoreImportResult }
  | { kind: 'done'; result: StoreImportResult }
  | { kind: 'error'; error: CliError }

export type StoreImport = {
  state: StoreImportState
  /** Opens the native dialog and previews the pick. */
  choose: () => Promise<void>
  apply: (skipClashes: boolean) => Promise<void>
  reset: () => void
}

const IDLE: StoreImportState = { kind: 'idle' }

function reducer(_state: StoreImportState, next: StoreImportState): StoreImportState {
  return next
}

function failure(error: unknown): StoreImportState {
  return { kind: 'error', error: { code: 'bridge_error', message: String(error) } }
}

/**
 * The import flow: choose a folder (main shows the dialog and previews it), then apply.
 * `onApplied` runs once when an import wrote plans, so the caller can read the store again.
 */
export function useStoreImport(onApplied: () => void): StoreImport {
  const [state, setState] = useReducer(reducer, IDLE)
  const stateRef = useRef<StoreImportState>(state)
  // A reply for a call that a newer one superseded is dropped.
  const generation = useRef(0)
  const appliedRef = useRef(onApplied)
  useEffect(() => {
    stateRef.current = state
    appliedRef.current = onApplied
  })

  const choose = async (): Promise<void> => {
    const mine = ++generation.current
    setState({ kind: 'picking' })
    try {
      const reply = await window.api.planner.storeImport({ from: null, mode: 'preview' })
      if (mine !== generation.current) {
        return
      }
      if (reply.ok) {
        setState({ kind: 'preview', result: reply.value })
      } else {
        setState(
          reply.error.code === 'import_cancelled' ? IDLE : { kind: 'error', error: reply.error }
        )
      }
    } catch (error) {
      if (mine === generation.current) {
        setState(failure(error))
      }
    }
  }

  const apply = async (skipClashes: boolean): Promise<void> => {
    const current = stateRef.current
    if (current.kind !== 'preview') {
      return
    }
    const mine = ++generation.current
    setState({ kind: 'applying', result: current.result })
    try {
      const reply = await window.api.planner.storeImport({
        from: current.result.from,
        mode: skipClashes ? 'apply-skip-clashes' : 'apply'
      })
      if (mine !== generation.current) {
        return
      }
      if (reply.ok) {
        setState({ kind: 'done', result: reply.value })
        if (reply.value.applied) {
          appliedRef.current()
        }
      } else {
        setState({ kind: 'error', error: reply.error })
      }
    } catch (error) {
      if (mine === generation.current) {
        setState(failure(error))
      }
    }
  }

  const reset = (): void => {
    generation.current += 1
    setState(IDLE)
  }

  return { state, choose, apply, reset }
}
