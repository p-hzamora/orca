import { SettingsSearchableSelect } from '@/components/settings/form-controls/SettingsSearchableSelect'
import { useTranslate } from '@/i18n/use-translate'

/** Option values cannot be empty, so "nothing chosen" travels as this marker. */
const NONE = '__none__'

export type SelectChoice = {
  value: string
  label: string
  detail?: string
  disabled?: boolean
  keywords?: string[]
}

export type OptionSelectProps = {
  value: string | null
  onChange: (value: string | null) => void
  disabled?: boolean
  id?: string
  'aria-label'?: string
  'aria-describedby'?: string
}

/** A controlled select over `choices`; a saved value that is not among them stays selectable. */
export function OptionSelect({
  value,
  onChange,
  choices,
  emptyLabel,
  loading,
  ...props
}: OptionSelectProps & {
  choices: readonly SelectChoice[]
  emptyLabel: string
  loading?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const known = value === null || choices.some((c) => c.value === value)
  const noChoices = choices.length === 0 && !loading
  const options = [
    { value: NONE, label: noChoices ? t('planner.agents.none', 'No models') : emptyLabel },
    ...(value !== null && !known ? [{ value, label: value }] : []),
    ...choices
  ]
  return (
    <SettingsSearchableSelect
      fitValue
      ariaLabel={props['aria-label'] ?? emptyLabel}
      id={props.id}
      describedBy={props['aria-describedby']}
      value={value ?? NONE}
      disabled={props.disabled || loading || noChoices}
      searchPlaceholder={t('planner.agents.search', 'Search…')}
      groups={[{ key: 'choices', options }]}
      onValueChange={(next) => onChange(next === NONE ? null : next)}
    />
  )
}
