import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { DialogCancel } from '@/components/ui/dialog-parts'
import { useTranslate } from '@/i18n/use-translate'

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {t('planner.steps.sharedTitle', '{{value0}} is used by {{value1}} workflow(s)', {
              value0: stepId,
              value1: workflows.length
            })}
          </DialogTitle>
          <DialogDescription>
            {within
              ? t(
                  'planner.steps.sharedBodyWithin',
                  'Change it for all of them, or give {{value0}} a step of its own with this change.',
                  { value0: within }
                )
              : t(
                  'planner.steps.sharedBody',
                  'Change it for all of them, or keep them on this version and save the change as the next one.'
                )}
          </DialogDescription>
        </DialogHeader>
        <ul className="scrollbar-sleek flex max-h-40 flex-col gap-0.5 overflow-y-auto font-mono text-xs">
          {workflows.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <DialogFooter>
          <DialogCancel />
          {within ? (
            <Button type="button" variant="outline" size="sm" onClick={onOnlyThis}>
              {t('planner.steps.sharedOnlyThis', 'Only {{value0}}', { value0: within })}
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={onVersion}>
              {t('planner.steps.saveVersion', 'Save as new version')}
            </Button>
          )}
          <Button type="button" size="sm" onClick={onAll}>
            {t('planner.steps.sharedAll', 'Update all {{value0}}', { value0: workflows.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
