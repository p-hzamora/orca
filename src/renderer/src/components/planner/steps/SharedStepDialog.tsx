import { useTranslate } from '@/i18n/use-translate'
import { SharedChangeDialog } from '../ui/SharedChangeDialog'

/** Asked when a save would change a step that more than the workflow at hand uses. */
export function SharedStepDialog({
  open,
  stepId,
  workflows,
  within,
  onOpenChange,
  onAll,
  onOnlyThis,
  onVersion
}: {
  open: boolean
  stepId: string
  workflows: readonly string[]
  /** The workflow the step was opened from, if any. */
  within?: string
  onOpenChange: (open: boolean) => void
  onAll: () => void
  onOnlyThis: () => void
  onVersion: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SharedChangeDialog
      open={open}
      body={t('planner.steps.sharedBody', '{{value0}} is used by {{value1}} workflow(s).', {
        value0: stepId,
        value1: workflows.length
      })}
      workflows={workflows}
      alone={within ? [within] : []}
      onOpenChange={onOpenChange}
      onAll={onAll}
      onOnly={onOnlyThis}
      onVersion={within ? undefined : onVersion}
    />
  )
}
