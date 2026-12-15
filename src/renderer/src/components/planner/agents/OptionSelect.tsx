import { useId } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useTranslate } from '@/i18n/use-translate'

/** Radix Select cannot hold an empty value, so "nothing chosen" travels as this marker. */
const NONE = '__none__'

export type SelectChoice = { value: string; label: string }

export type OptionSelectProps = {
  value: string | null
  onChange: (value: string | null) => void
  disabled?: boolean
  id?: string
  'aria-label'?: string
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
  const fallbackId = useId()
  const known = value === null || choices.some((c) => c.value === value)
  const noChoices = choices.length === 0 && !loading
  return (
    <Select
      value={value ?? NONE}
      onValueChange={(next) => {
        // Radix emits '' while its option list catches up with a late-loaded catalog; that is not a choice.
        if (next !== NONE && next !== value && !choices.some((c) => c.value === next)) {
          return
        }
        onChange(next === NONE ? null : next)
      }}
      disabled={props.disabled || loading || noChoices}
    >
      <SelectTrigger
        size="xs"
        id={props.id ?? fallbackId}
        aria-label={props['aria-label']}
        className="min-w-0 max-w-full"
      >
        <SelectValue
          placeholder={loading ? t('planner.agents.loading', 'Loading models…') : emptyLabel}
        />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>
          {noChoices ? t('planner.agents.none', 'No models') : emptyLabel}
        </SelectItem>
        {value !== null && !known ? <SelectItem value={value}>{value}</SelectItem> : null}
        {choices.map((c) => (
          <SelectItem key={c.value} value={c.value}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
