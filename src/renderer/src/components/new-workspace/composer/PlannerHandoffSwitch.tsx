import React from 'react'
import { SwitchIndicator } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { PlannerHandoffControl } from './use-planner-handoff'

export function PlannerHandoffSwitch({
  control
}: {
  control: PlannerHandoffControl
}): React.JSX.Element {
  const t = useTranslate()
  const blocked = control.disabledReason !== null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          role="switch"
          aria-checked={control.checked}
          // Why: aria-disabled keeps the switch focusable, so its tooltip can say why it is off.
          aria-disabled={blocked}
          onClick={() => {
            if (!blocked) {
              control.onChange(!control.checked)
            }
          }}
          className={cn(
            'group flex w-fit items-center gap-2 rounded-md text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
            blocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
          )}
        >
          <SwitchIndicator checked={control.checked} />
          <span className="whitespace-nowrap text-muted-foreground transition-colors group-hover:text-foreground">
            {t('components.newWorkspace.plannerHandoff.label', 'Set as Planner')}
          </span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-64">
        {control.disabledReason ??
          t(
            'components.newWorkspace.plannerHandoff.hint',
            'This workspace plans and coordinates the work with orca-planner, starting from the linked task or a request you write. The plan shows on the Planner board.'
          )}
      </TooltipContent>
    </Tooltip>
  )
}
