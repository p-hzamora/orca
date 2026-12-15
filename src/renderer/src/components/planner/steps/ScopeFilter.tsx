import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type { Translate } from '@/i18n/use-translate'
import { SCOPES, type Scope } from './scope'

type ScopeFilterProps = {
  value: Scope
  counts: Record<Scope, number>
  onChange: (scope: Scope) => void
  className?: string
}

function scopeLabel(scope: Scope, t: Translate): string {
  switch (scope) {
    case 'all':
      return t('planner.steps.scopeAll', 'All')
    case 'project':
      return t('planner.steps.scopeProject', 'Project')
    case 'user':
      return t('planner.steps.scopeUser', 'User')
  }
}

function scopeTitle(scope: Scope, t: Translate): string {
  switch (scope) {
    case 'all':
      return t('planner.steps.scopeAllTitle', 'Steps from both stores')
    case 'project':
      return t('planner.steps.scopeProjectTitle', 'This repo’s .orca-planner store')
    case 'user':
      return t('planner.steps.scopeUserTitle', 'Your user store, shared by every project')
  }
}

/** All | Project | User: which store's steps to show, each with how many match. */
export function ScopeFilter({
  value,
  counts,
  onChange,
  className
}: ScopeFilterProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <ToggleGroup
      type="single"
      variant="segmented-pill"
      size="sm"
      value={value}
      // Radix reports '' when the pressed item is pressed again; a scope always stays chosen.
      onValueChange={(next) => {
        const scope = SCOPES.find((s) => s === next)
        if (scope) {
          onChange(scope)
        }
      }}
      aria-label={t('planner.steps.scope', 'Scope')}
      className={className}
    >
      {SCOPES.map((scope) => (
        <Tooltip key={scope}>
          <TooltipTrigger asChild>
            <ToggleGroupItem
              value={scope}
              aria-label={t('planner.steps.scopeCount', '{{value0}}, {{value1}} steps', {
                value0: scopeLabel(scope, t),
                value1: counts[scope]
              })}
            >
              <span className="flex items-center gap-1.5">
                {scopeLabel(scope, t)}
                <span aria-hidden className="text-2xs tabular-nums opacity-70">
                  {counts[scope]}
                </span>
              </span>
            </ToggleGroupItem>
          </TooltipTrigger>
          <TooltipContent side="bottom">{scopeTitle(scope, t)}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  )
}
