import { useState } from 'react'
import { Lock, Share2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { workflowsUsing } from '../domain/step-users'
import { plannerClient, toCliError } from '../lib'
import { toastError, toastOk } from '../lib/toasts'

/** Whose step it is, and the switch between one workflow's own step and a shared one. */
export function StepOwnerControl({
  entry,
  onChanged
}: {
  entry: StepDefinitionEntry
  onChanged: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const { owner } = entry
  const users = workflowsUsing(entry)
  const change = async (args: string[]): Promise<void> => {
    setBusy(true)
    try {
      const saved = await plannerClient<StepDefinitionEntry>([
        'step-definition',
        'share',
        entry.step.id,
        ...args,
        '--yes'
      ])
      // Taking the mark off is not enough when another workflow uses another version.
      toastOk(
        saved.owner
          ? t('planner.steps.nowOwned', '{{value0}} is only in {{value1}} now', {
              value0: entry.step.id,
              value1: saved.owner
            })
          : t('planner.steps.sharedDone', '{{value0}} is shared', { value0: entry.step.id })
      )
      onChanged()
    } catch (error) {
      toastError(toCliError(error))
    }
    setBusy(false)
  }
  return (
    <>
      <Badge variant="secondary">
        {owner
          ? t('planner.steps.ownedBy', 'only in {{value0}}', { value0: owner })
          : t('planner.steps.shared', 'shared')}
      </Badge>
      {owner ? (
        <Button
          type="button"
          variant="ghost-muted"
          size="toolbar"
          disabled={busy}
          title={t('planner.steps.shareHint', 'Offer this step to every workflow')}
          onClick={() => void change([])}
        >
          <Share2 aria-hidden /> {t('planner.steps.share', 'Share')}
        </Button>
      ) : users.length === 1 ? (
        <Button
          type="button"
          variant="ghost-muted"
          size="toolbar"
          disabled={busy}
          title={t('planner.steps.unshareHint', 'Offer this step only in {{value0}}', {
            value0: users[0]
          })}
          onClick={() => void change(['--off'])}
        >
          <Lock aria-hidden /> {t('planner.steps.unshare', 'Stop sharing')}
        </Button>
      ) : null}
    </>
  )
}
