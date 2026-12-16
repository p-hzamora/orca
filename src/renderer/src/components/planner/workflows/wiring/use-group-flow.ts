import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { toastOk } from '../../lib/toasts'
import {
  createGroupUseCases,
  createWorkflowStoreAdapter,
  groupable,
  refusalText,
  suggestWorkflowId,
  WorkflowStoreError,
  type GroupCatalog,
  type GroupPreview,
  type GroupResult,
  type SelectionMenuAnchor
} from '../group'
import type { Draft } from '../model/model'
import type { Scope } from '../model/workflow-actions'

export type GroupDialogState = {
  open: boolean
  ids: string[]
  preview: GroupPreview | 'loading' | null
  error: string | null
  busy: boolean
}
const CLOSED: GroupDialogState = { open: false, ids: [], preview: null, error: null, busy: false }

/** Owns the group flow: the pointer menu, the dialog and the create-then-rewrite command. */
export function useGroupFlow(args: {
  draft: Draft | null
  /** A workflow not saved yet cannot be rewritten in the store. */
  saved: boolean
  taken: ReadonlySet<string>
  catalog: GroupCatalog
  onGrouped: (result: GroupResult) => void
}): {
  picks: ReadonlySet<string>
  setPicks: (picks: ReadonlySet<string>) => void
  reason: string | null
  anchor: SelectionMenuAnchor | null
  openMenu: (at: SelectionMenuAnchor) => void
  closeMenu: () => void
  dialog: GroupDialogState
  suggestedId: string
  openDialog: () => void
  closeDialog: () => void
  submit: (id: string, scope: Scope) => void
} {
  const { draft, saved, taken, catalog, onGrouped } = args
  const t = useTranslate()
  const [cases] = useState(() => createGroupUseCases(createWorkflowStoreAdapter()))
  const [picks, setPicks] = useState<ReadonlySet<string>>(new Set())
  const [anchor, setAnchor] = useState<SelectionMenuAnchor | null>(null)
  const [dialog, setDialog] = useState<GroupDialogState>(CLOSED)

  const check = draft ? groupable(draft, picks) : null
  const reason = !saved
    ? t('planner.workflows.group.saveFirst', 'Save the workflow before grouping its steps.')
    : check && !check.ok
      ? refusalText(t, check.reason)
      : null
  const suggestedId = suggestWorkflowId(draft?.id ?? 'workflow', taken)

  const openDialog = (): void => {
    if (!draft || reason) {
      return
    }
    const ids = [...picks]
    setAnchor(null)
    setDialog({ ...CLOSED, open: true, ids, preview: 'loading' })
    cases.preview({ source: draft.id, nodeIds: ids }, draft, catalog).then(
      (preview) => setDialog((d) => (d.open ? { ...d, preview } : d)),
      (e: unknown) => setDialog((d) => ({ ...d, preview: null, error: messageOf(e) }))
    )
  }

  const submit = (id: string, scope: Scope): void => {
    if (!draft) {
      return
    }
    setDialog((d) => ({ ...d, busy: true, error: null }))
    cases
      .group(
        { selection: { source: draft.id, nodeIds: dialog.ids }, newId: id, scope },
        draft,
        catalog
      )
      .then(
        (result) => {
          setDialog(CLOSED)
          toastOk(t('planner.workflows.group.done', 'Created workflow {{value0}}', { value0: id }))
          onGrouped(result)
        },
        (e: unknown) => setDialog((d) => ({ ...d, busy: false, error: errorText(t, e) }))
      )
  }

  return {
    picks,
    setPicks,
    reason,
    anchor,
    openMenu: setAnchor,
    closeMenu: () => setAnchor(null),
    dialog,
    suggestedId,
    openDialog,
    closeDialog: () => setDialog(CLOSED),
    submit
  }
}

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function errorText(t: (key: string, fallback: string) => string, e: unknown): string {
  if (e instanceof WorkflowStoreError && e.code === 'restore-failed') {
    return `${e.message} ${t('planner.workflows.group.orphan', 'Delete it from the Workflows list, then try again.')}`
  }
  return messageOf(e)
}
