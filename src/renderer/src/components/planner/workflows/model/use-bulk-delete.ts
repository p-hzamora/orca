import { useEffect, useState } from 'react'
import { mapWithConcurrency } from '#shared/concurrency/map-with-concurrency'
import type { CliError } from '#shared/planner/planner-types'
import { useTranslate } from '@/i18n/use-translate'
import { run, toCliError } from '../../lib/planner-client'
import { toastError, toastOk } from '../../lib/toasts'
import { planBulkDelete, type BulkPlan } from './bulk-delete'
import type { DeletePreview } from './delete-preview'
import { deleteArgs, deleteWorkflow, type Scope } from './workflow-actions'

export type BulkTarget = { readonly id: string; readonly scope: Scope }

// Every CLI call starts a process.
const PREVIEWS_AT_ONCE = 3

export type BulkCheck =
  | { status: 'checking' }
  | { status: 'ready'; plan: BulkPlan }
  | { status: 'failed'; error: CliError }

const CHECKING: BulkCheck = { status: 'checking' }

async function check(targets: readonly BulkTarget[]): Promise<BulkCheck> {
  try {
    const previews = await mapWithConcurrency(targets, PREVIEWS_AT_ONCE, ({ id, scope }) =>
      run<DeletePreview>([...deleteArgs(id, scope, null), '--preview'], { quiet: true })
    )
    return { status: 'ready', plan: planBulkDelete(previews) }
  } catch (error) {
    return { status: 'failed', error: toCliError(error) }
  }
}

/** Deletes one at a time, in the plan's order, and goes on after a failure. */
async function removeAll(
  { remove }: BulkPlan,
  targets: readonly BulkTarget[],
  onDone: (count: number) => void
): Promise<CliError[]> {
  const scopes = new Map(targets.map((target) => [target.id, target.scope]))
  const failures: CliError[] = []
  onDone(0)
  for (const [index, { id, tasks }] of remove.entries()) {
    const failure = await deleteWorkflow(id, scopes.get(id) ?? 'project', {
      force: tasks.length > 0
    }).then(() => null, toCliError)
    if (failure) {
      failures.push(failure)
    }
    onDone(index + 1)
  }
  return failures
}

/** Checks what holds the chosen workflows, then deletes the ones that can go. A new `targets` array checks again. */
export function useBulkDelete(
  targets: readonly BulkTarget[],
  onDone: () => Promise<void>
): {
  found: BulkCheck
  /** How many are deleted so far; null while nothing runs. */
  done: number | null
  remove: () => Promise<void>
} {
  const t = useTranslate()
  const [checked, setChecked] = useState({ targets, found: CHECKING })
  const [done, setDone] = useState<number | null>(null)
  useEffect(() => {
    let live = true
    void check(targets).then((found) => {
      if (live) {
        setChecked({ targets, found })
      }
    })
    return () => {
      live = false
    }
  }, [targets])
  const found = checked.targets === targets ? checked.found : CHECKING

  const remove = async (): Promise<void> => {
    if (found.status !== 'ready' || done !== null) {
      return
    }
    const { plan } = found
    const failures = await removeAll(plan, targets, setDone)
    const deleted = plan.remove.length - failures.length
    if (deleted > 0) {
      toastOk(
        t('planner.workflows.bulk.deleted', 'Deleted {{count}} workflows', {
          count: deleted,
          defaultValue_one: 'Deleted {{count}} workflow'
        })
      )
    }
    failures.forEach(toastError)
    await onDone()
  }

  return { found, done, remove }
}
