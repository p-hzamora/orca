import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { toCliError } from '../../lib/planner-client'
import { toastError, toastOk } from '../../lib/toasts'
import { deleteWorkflow, type Issue } from './workflow-actions'

type Deleting = { id: string; busy: boolean }

/** Asking for, then running, the delete of a workflow or of one of its versions. */
export function useDeleteWorkflow(a: {
  layer: string | undefined
  setDirty: (dirty: boolean) => void
  setIssues: (issues: Issue[] | null) => void
  onSaved: (id: string) => void
  onDeleted: () => void
  refetchList: () => Promise<void>
  refetchShow: () => Promise<void>
}): {
  deleting: Deleting | null
  setDeleting: (deleting: Deleting | null) => void
  removeWorkflow: (choice: { version: number | null; force: boolean }) => Promise<void>
} {
  const t = useTranslate()
  const [deleting, setDeleting] = useState<Deleting | null>(null)

  const removeWorkflow = async (choice: {
    version: number | null
    force: boolean
  }): Promise<void> => {
    if (!deleting) {
      return
    }
    setDeleting({ ...deleting, busy: true })
    const scope = a.layer === 'user' ? 'user' : 'project'
    const error = await deleteWorkflow(deleting.id, scope, choice).then(
      () => null,
      (e: unknown) => toCliError(e)
    )
    setDeleting(null)
    if (error) {
      toastError(error)
      return
    }
    toastOk(
      t('planner.workflows.deleted', 'Deleted {{value0}}', {
        value0: choice.version === null ? deleting.id : `${deleting.id}@${choice.version}`
      })
    )
    a.setDirty(false)
    a.setIssues(null)
    if (choice.version === null) {
      a.onDeleted()
      await a.refetchList()
      return
    }
    // The other versions stay, so the latest one opens.
    a.onSaved(deleting.id)
    await Promise.all([a.refetchList(), a.refetchShow()])
  }

  return { deleting, setDeleting, removeWorkflow }
}
