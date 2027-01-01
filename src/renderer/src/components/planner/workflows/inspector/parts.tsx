import { X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

export function Labeled({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      {label}
      {children}
    </label>
  )
}

export function Hint({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>
}

export function Tags({ items }: { items: string[] }): React.JSX.Element {
  const t = useTranslate()
  if (!items.length) {
    return (
      <span className="text-xs text-muted-foreground">
        {t('planner.workflows.inspector.none', 'none')}
      </span>
    )
  }
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((x) => (
        <Badge key={x} variant="compactOutline">
          {x}
        </Badge>
      ))}
    </div>
  )
}

export function Heading({
  title,
  sub,
  onClose
}: {
  title: string
  sub: string
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold">{title}</h2>
        <p className="font-mono text-xs text-muted-foreground">{sub}</p>
      </div>
      <Button
        variant="ghost-muted"
        size="icon-sm"
        aria-label={t('planner.workflows.inspector.close', 'Close inspector')}
        onClick={onClose}
      >
        <X />
      </Button>
    </div>
  )
}
