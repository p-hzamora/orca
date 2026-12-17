import { useId } from 'react'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useTranslate } from '@/i18n/use-translate'
import { isLinkMode, LINK_MODES, type LinkMode } from '../../../../../shared/planner/plan-link-mode'

type Props = {
  readonly from: string
  readonly to: string
  readonly mode: LinkMode
  readonly disabled: boolean
  readonly describedBy: string | null
  onChange(mode: LinkMode): void
}

/** The two modes of a link as visible radios: a native-equivalent group, one name per link. */
export function LinkModeControl(props: Props): React.JSX.Element {
  const { from, to, mode, disabled, describedBy, onChange } = props
  const t = useTranslate()
  const base = useId()
  const legendId = `${base}-legend`
  const labels: Record<LinkMode, string> = {
    'after-output': t('planner.planView.modeAfterOutput', 'After output'),
    'after-task': t('planner.planView.modeAfterTask', 'After task')
  }
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0" disabled={disabled}>
      <legend id={legendId} className="sr-only">
        {t('planner.planView.modeLegend', 'Mode of link {{value0}} to {{value1}}', {
          value0: from,
          value1: to
        })}
      </legend>
      <RadioGroup
        layout="inline"
        value={mode}
        aria-labelledby={legendId}
        aria-describedby={describedBy ?? undefined}
        onValueChange={(value) => {
          if (isLinkMode(value)) {
            onChange(value)
          }
        }}
      >
        {LINK_MODES.map((option) => (
          <div key={option} className="flex items-center gap-1.5">
            <RadioGroupItem value={option} id={`${base}-${option}`} disabled={disabled} />
            <Label htmlFor={`${base}-${option}`} className="text-xs font-normal">
              {labels[option]}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  )
}
