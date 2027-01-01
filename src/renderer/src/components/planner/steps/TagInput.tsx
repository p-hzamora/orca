import { X } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

type TagInputProps = {
  values: readonly string[]
  onChange: (values: string[]) => void
  label: string
  placeholder?: string
  mono?: boolean
  id?: string
}

/** A list of short values as tags: Enter or comma adds, Backspace on an empty field removes the last. */
export function TagInput({
  values,
  onChange,
  label,
  placeholder,
  mono = true,
  id
}: TagInputProps): React.JSX.Element {
  const t = useTranslate()
  const [text, setText] = useState('')

  const add = (raw: string): void => {
    const next = [...values]
    for (const part of raw.split(',').map((v) => v.trim())) {
      if (part && !next.includes(part)) {
        next.push(part)
      }
    }
    onChange(next)
    setText('')
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.nativeEvent.isComposing) {
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (text.trim()) {
        add(text)
      }
    } else if (e.key === 'Backspace' && !text && values.length > 0) {
      onChange(values.slice(0, -1))
    }
  }

  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      {values.length > 0 ? (
        <ul className="flex flex-wrap gap-1">
          {values.map((v) => (
            <li key={v}>
              <Badge variant="outline">
                <span className={cn(mono && 'font-mono')}>{v}</span>
                <Button
                  type="button"
                  variant="ghost-muted"
                  size="icon-xs"
                  className="size-4"
                  aria-label={t('planner.steps.removeTag', 'Remove {{value0}}', { value0: v })}
                  onClick={() => onChange(values.filter((x) => x !== v))}
                >
                  <X />
                </Button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        id={id}
        aria-label={label}
        value={text}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) =>
          e.target.value.endsWith(',') ? add(e.target.value) : setText(e.target.value)
        }
        onKeyDown={onKeyDown}
        onBlur={() => text.trim() && add(text)}
        variant={mono ? 'code' : 'default'}
        className="h-8"
      />
    </div>
  )
}
