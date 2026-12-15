import { Plus, X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { cn } from '@/lib/class-names'

/** A section of the form: a heading and an optional hint above its fields. */
export function Section({
  title,
  hint,
  children
}: {
  title: string
  hint?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-3 border-b border-border px-(--rail-page-gutter) py-4 last:border-b-0">
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-semibold">{title}</h3>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      {children}
    </section>
  )
}

/** A label, its control and a hint wired with ids from `useId`. */
export function Field({
  label,
  hint,
  error,
  className,
  children
}: {
  label: string
  hint?: string
  error?: string
  className?: string
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode
}): React.JSX.Element {
  const id = useId()
  const hintId = `${id}-hint`
  const describedBy = hint || error ? hintId : undefined
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, describedBy })}
      {error ? (
        <p id={hintId} className="text-2xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-2xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export type Choice = { value: string; label: string }

export function ChoiceSelect({
  id,
  value,
  choices,
  onChange,
  disabled,
  'aria-label': ariaLabel,
  className
}: {
  id?: string
  value: string
  choices: readonly Choice[]
  onChange: (value: string) => void
  disabled?: boolean
  'aria-label'?: string
  className?: string
}): React.JSX.Element {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} size="sm" aria-label={ariaLabel} className={cn('w-full', className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {choices.map((c) => (
          <SelectItem key={c.value} value={c.value}>
            {c.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** A remove button for a repeatable row. */
export function RemoveButton({
  label,
  onClick
}: {
  label: string
  onClick: () => void
}): React.JSX.Element {
  return (
    <Button type="button" variant="ghost-muted" size="icon-xs" aria-label={label} onClick={onClick}>
      <X />
    </Button>
  )
}

export function AddButton({
  children,
  onClick
}: {
  children: ReactNode
  onClick: () => void
}): React.JSX.Element {
  return (
    <Button type="button" variant="outline" size="xs" className="w-fit" onClick={onClick}>
      <Plus aria-hidden />
      {children}
    </Button>
  )
}
