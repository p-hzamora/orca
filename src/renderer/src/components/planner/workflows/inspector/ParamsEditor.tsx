import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { useState } from 'react'
import type { Param } from '../../../../../../shared/planner/planner-types'

/** `str` parameters: their default and the values a task may pass. */
export function StrParams({
  params,
  onChange
}: {
  params: Record<string, Param>
  onChange: (p: Record<string, Param>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [name, setName] = useState('')
  const set = (key: string, patch: Partial<Param>): void =>
    onChange({ ...params, [key]: { ...params[key], ...patch } })
  const valid = /^[a-z][a-z0-9_]*$/.test(name) && !(name in params)
  return (
    <div className="flex flex-col gap-2">
      {Object.entries(params)
        .filter(([, p]) => p.type === 'str')
        .map(([key, p]) => (
          <div key={key} className="flex flex-col gap-1 rounded-md bg-muted p-2 text-xs">
            <div className="flex items-center justify-between font-mono">
              {t('planner.workflows.inspector.strParam', '{{value0}}: str', { value0: key })}
              <Button
                variant="ghost-muted-destructive"
                size="icon-xs"
                aria-label={t(
                  'planner.workflows.inspector.removeParam',
                  'Remove parameter {{value0}}',
                  { value0: key }
                )}
                onClick={() =>
                  onChange(Object.fromEntries(Object.entries(params).filter(([k]) => k !== key)))
                }
              >
                <X />
              </Button>
            </div>
            <Input
              variant="code"
              aria-label={t('planner.workflows.inspector.defaultOf', 'Default of {{value0}}', {
                value0: key
              })}
              className="h-7"
              placeholder={t('planner.workflows.inspector.default', 'default')}
              value={p.default ?? ''}
              onChange={(e) => set(key, { default: e.target.value || null })}
            />
            <ValuesInput
              label={t('planner.workflows.inspector.valuesOf', 'Values of {{value0}}', {
                value0: key
              })}
              values={p.values ?? []}
              onChange={(values) => set(key, { values })}
            />
          </div>
        ))}
      <div className="flex gap-1.5">
        <Input
          variant="code"
          aria-label={t('planner.workflows.inspector.newParam', 'New parameter name')}
          className="h-7"
          placeholder={t('planner.workflows.inspector.paramPlaceholder', 'language')}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          variant="outline"
          size="xs"
          disabled={!valid}
          onClick={() => {
            onChange({ ...params, [name]: { type: 'str', default: null, values: [] } })
            setName('')
          }}
        >
          {t('planner.workflows.inspector.addParam', 'Add str parameter')}
        </Button>
      </div>
    </div>
  )
}

/** A comma-separated list, kept as typed while it has focus. */
function ValuesInput({
  label,
  values,
  onChange
}: {
  label: string
  values: string[]
  onChange: (v: string[]) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [typed, setTyped] = useState<string | null>(null)
  return (
    <Input
      variant="code"
      aria-label={label}
      className="h-7"
      placeholder={t(
        'planner.workflows.inspector.allowedValues',
        'allowed values, comma separated'
      )}
      value={typed ?? values.join(', ')}
      onChange={(e) => {
        setTyped(e.target.value)
        onChange(
          e.target.value
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean)
        )
      }}
      onBlur={() => setTyped(null)}
    />
  )
}
