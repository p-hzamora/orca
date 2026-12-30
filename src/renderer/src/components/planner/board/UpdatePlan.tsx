import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel, DialogError } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'
import type { RefreshedPlan } from '#shared/planner/planner-types'
import { perform } from '../lib/actions'
import { useCli } from '../lib/use-cli'

/** Brings the saved edits of the plan's workflows and steps into the plan, after showing them. */
export function UpdatePlan({
  planId,
  onUpdated
}: {
  planId: string
  onUpdated: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="outline" size="toolbar" onClick={() => setOpen(true)}>
        <RefreshCw className="size-3.5" aria-hidden />
        {t('planner.updatePlan.button', 'Update this plan')}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open ? (
          <UpdatePlanBody
            planId={planId}
            onUpdated={() => {
              setOpen(false)
              onUpdated()
            }}
          />
        ) : null}
      </Dialog>
    </>
  )
}

function UpdatePlanBody({
  planId,
  onUpdated
}: {
  planId: string
  onUpdated: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const preview = useCli<RefreshedPlan>(['plan', 'refresh', planId, '--preview'])
  const [busy, setBusy] = useState(false)
  const tasks = (preview.data?.tasks ?? []).filter((task) => task.outcome !== 'unchanged')
  const updates = tasks.some((task) => task.outcome === 'updated')

  const apply = async (): Promise<void> => {
    setBusy(true)
    const done = await perform<RefreshedPlan>(
      ['plan', 'refresh', planId, '--yes'],
      t('planner.updatePlan.done', 'Updated {{value0}}', { value0: planId })
    )
    setBusy(false)
    if (done) {
      onUpdated()
    }
  }

  return (
    <DialogContent className="sm:max-w-lg" busy={busy}>
      <DialogHeader>
        <DialogTitle>{t('planner.updatePlan.title', 'Update this plan')}</DialogTitle>
        <DialogDescription>
          {t(
            'planner.updatePlan.body',
            'Brings the latest edits of its workflows and steps into the plan. Steps that already started stay as they are, and so do the models you chose here.'
          )}
        </DialogDescription>
      </DialogHeader>
      {preview.error ? <DialogError>{preview.error.message}</DialogError> : null}
      {!preview.data && !preview.error ? (
        <div aria-busy className="h-10 animate-pulse rounded-md bg-muted/60" />
      ) : null}
      {preview.data && tasks.length === 0 ? (
        <p className="text-sm">
          {t('planner.updatePlan.current', 'This plan already has the latest edits.')}
        </p>
      ) : null}
      {tasks.length > 0 ? (
        <ul className="scrollbar-sleek flex max-h-72 flex-col gap-2 overflow-y-auto text-xs">
          {tasks.map((task) => (
            <li key={task.id} className="flex flex-col gap-0.5 rounded-md bg-muted px-2.5 py-2">
              <span className="font-mono font-medium">{task.id}</span>
              {task.outcome === 'skipped' ? (
                <span className="text-status-warning-text">
                  {t('planner.updatePlan.skipped', 'Not updated: {{value0}}', {
                    value0: task.reason ?? ''
                  })}
                </span>
              ) : (
                <span>
                  {t('planner.updatePlan.uses', 'Uses {{value0}}.', {
                    value0: task.workflow ?? ''
                  })}
                  {task.changed.length > 0
                    ? ` ${t('planner.updatePlan.changed', 'New content: {{value0}}', {
                        value0: task.changed.join(', ')
                      })}`
                    : ''}
                </span>
              )}
              {task.kept.length > 0 ? (
                <span className="text-muted-foreground">
                  {t('planner.updatePlan.kept', 'Already ran, stays: {{value0}}', {
                    value0: task.kept.join(', ')
                  })}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <DialogFooter>
        <DialogCancel />
        <Button type="button" size="sm" disabled={busy || !updates} onClick={() => void apply()}>
          {t('planner.updatePlan.apply', 'Update')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
