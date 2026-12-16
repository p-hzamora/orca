import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { toastOk } from '../../lib/toasts'
import type { ImportedDraft } from '../import'

/** Opens the import dialog and, once the draft is saved, lists it and opens it. */
export function useImportFlow(args: {
  onOpenDraft: (id: string) => void
  refreshCatalog: () => Promise<void>
}): {
  open: boolean
  setOpen: (open: boolean) => void
  onImported: (draft: ImportedDraft) => void
} {
  const { onOpenDraft, refreshCatalog } = args
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return {
    open,
    setOpen,
    onImported: (draft) => {
      setOpen(false)
      const next = draft.result.steps.length
        ? t(
            'planner.workflows.import.fillSteps',
            'Fill in the placeholder steps before running it.'
          )
        : ''
      toastOk(
        t('planner.workflows.import.done', 'Draft {{value0}} created from the image. {{value1}}', {
          value0: draft.id,
          value1: next
        })
      )
      void refreshCatalog().then(() => onOpenDraft(draft.id))
    }
  }
}
