import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import type { Param } from '#shared/planner/planner-types'
import { OptionSelect } from '../agents/OptionSelect'

/** One control per workflow param; an empty value means "use the workflow default". */
export function ParamFields({
  params,
  values,
  disabled,
  onChange
}: {
  params: Readonly<Record<string, Param>>
  values: Readonly<Record<string, string>>
  disabled?: boolean
  onChange: (values: Record<string, string>) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const baseId = useId()
  const entries = Object.entries(params)
  if (entries.length === 0) {
    return null
  }
  const set = (name: string, value: string | null): void =>
    onChange({ ...values, [name]: value ?? '' })
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-1 text-xs font-medium text-muted-foreground">
        {t('planner.new.params', 'Parameters')}
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {entries.map(([name, p]) => {
          const id = `${baseId}-${name}`
          const fallback = t('planner.new.paramDefault', 'default ({{value0}})', {
            value0: String(p.default ?? '')
          })
          const choices = p.type === 'bool' ? ['true', 'false'] : (p.values ?? [])
          return (
            <div key={name} className="flex min-w-0 flex-col gap-1.5" title={p.description}>
              <Label htmlFor={id} variant="settings">
                <span className="font-mono">{name}</span>
              </Label>
              {choices.length > 0 ? (
                <OptionSelect
                  id={id}
                  aria-label={name}
                  value={values[name] || null}
                  onChange={(v) => set(name, v)}
                  emptyLabel={fallback}
                  choices={choices.map((v) => ({ value: v, label: v }))}
                />
              ) : (
                <Input
                  id={id}
                  autoComplete="off"
                  density="compact"
                  placeholder={String(p.default ?? '')}
                  value={values[name] ?? ''}
                  onChange={(e) => set(name, e.target.value)}
                />
              )}
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
