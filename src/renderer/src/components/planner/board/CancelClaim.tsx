import { useState } from 'react'
import { Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { Attempt } from '#shared/planner/planner-types'
import { claimHolder, type ClaimHolder } from './release-claim'
import type { StepActions } from './use-step-actions'

/** Cancels a claim. When Orca cannot stop its worker, the person must say that no agent runs. */
export function CancelClaim({
  attempt,
  actions
}: {
  attempt: Attempt
  actions: Pick<StepActions, 'pending' | 'release' | 'releaseUnstopped'>
}): React.JSX.Element {
  const t = useTranslate()
  // Kept per kind: a worker that gets recorded while this asks can be stopped after all.
  const [askedFor, setAskedFor] = useState<ClaimHolder['kind'] | null>(null)
  const busy = actions.pending !== null
  const { kind } = claimHolder(attempt)
  const cancel = async (): Promise<void> => {
    if (kind === 'starting') {
      setAskedFor(kind)
      return
    }
    const cancelled = await actions.release()
    setAskedFor(!cancelled && kind === 'worker' ? kind : null)
  }
  if (askedFor === kind) {
    return (
      <div role="alert" className="flex flex-col gap-2 rounded-md bg-muted p-2.5 text-xs">
        <p>
          {t(
            'planner.drawer.claimMayRun',
            'Orca cannot stop the worker of this claim. Check the workspace: if an agent still works on this step, close its terminal first.'
          )}
        </p>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={busy}
          onClick={() => void actions.releaseUnstopped()}
        >
          <Undo2 aria-hidden />
          {t('planner.drawer.cancelUnstopped', 'No agent is running, cancel claim')}
        </Button>
      </div>
    )
  }
  return (
    <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void cancel()}>
      <Undo2 aria-hidden />
      {kind === 'worker'
        ? t('planner.drawer.stopWorker', 'Stop worker and cancel claim')
        : t('planner.drawer.cancelClaim', 'Cancel claim')}
    </Button>
  )
}
