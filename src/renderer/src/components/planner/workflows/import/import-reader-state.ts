import type { CliError, ImageImportResult } from '../../../../../../shared/planner/planner-types'
import type { importImagePreview } from '../../lib/planner-client'

export type ReaderState =
  | { kind: 'idle' }
  | { kind: 'running'; attempt: number; elapsedMs: number }
  | { kind: 'done'; result: ImageImportResult }
  | { kind: 'failed'; error: CliError }

export type ReaderAction =
  | { type: 'start' }
  | { type: 'progress'; attempt: number; elapsedMs: number }
  | { type: 'done'; result: ImageImportResult }
  | { type: 'fail'; error: CliError }
  | { type: 'cancel' }
  | { type: 'reset' }

export type ImageReader = typeof importImagePreview

export const initialReaderState: ReaderState = { kind: 'idle' }

export function readerReducer(state: ReaderState, action: ReaderAction): ReaderState {
  switch (action.type) {
    case 'reset':
      return initialReaderState
    case 'start':
      return state.kind === 'running' ? state : { kind: 'running', attempt: 0, elapsedMs: 0 }
    case 'progress':
      return state.kind === 'running'
        ? { kind: 'running', attempt: action.attempt, elapsedMs: action.elapsedMs }
        : state
    case 'done':
      return state.kind === 'running' ? { kind: 'done', result: action.result } : state
    case 'fail':
      return state.kind === 'running' ? { kind: 'failed', error: action.error } : state
    case 'cancel':
      return state.kind === 'running' ? initialReaderState : state
  }
}
