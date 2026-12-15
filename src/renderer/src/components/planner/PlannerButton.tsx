import { Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'

/** Opens the Planner page from the Tasks header, for any task provider. Disabled, with the reason, for a remote repository. */
export function PlannerButton({
  disabledReason,
  onOpen
}: {
  disabledReason?: 'remote'
  onOpen?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const button = (
    <Button
      type="button"
      variant="outline"
      size="toolbar"
      disabled={disabledReason !== undefined}
      onClick={onOpen ?? appStoreActions.openPlannerPage}
      data-planner-open=""
    >
      <Workflow className="size-3.5" aria-hidden />
      {t('planner.open', 'Planner')}
    </Button>
  )
  if (!disabledReason) {
    return button
  }
  // A disabled button takes no focus or hover, so the tooltip hangs on a focusable wrapper.
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="inline-flex rounded-md focus-visible:ring-2 focus-visible:ring-ring"
        >
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {t('planner.remoteOnly', 'Planner works on local repositories only.')}
      </TooltipContent>
    </Tooltip>
  )
}
