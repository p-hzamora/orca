import { GripVertical, Plus } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { KindIcon } from '../../domain/StepBits'
import { ROLE_PREFIX } from '../model/model'

const CARD =
  'group relative flex w-full cursor-grab flex-col gap-1 rounded-md border border-border bg-card px-2.5 py-2 pl-6 text-left transition-colors hover:border-input hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing'

function dragRef(ref: string): (e: React.DragEvent) => void {
  return (e) => {
    e.dataTransfer.setData('application/x-orca-step', ref)
    e.dataTransfer.effectAllowed = 'copy'
  }
}

function Grip(): React.JSX.Element {
  return (
    <GripVertical
      aria-hidden
      className="absolute top-2.5 left-1 size-3.5 text-muted-foreground/40 group-hover:text-muted-foreground"
    />
  )
}

/** A step or a workflow to click, or drag onto the canvas. */
export function PaletteCard({
  reference,
  onAdd,
  label,
  kind,
  name,
  version,
  badge,
  description,
  data
}: {
  reference: string
  onAdd: (ref: string) => void
  label: string
  kind: React.ComponentProps<typeof KindIcon>['kind']
  name: string
  version: string
  badge?: React.ReactNode
  description: string
  /** The names it reads and writes. */
  data?: string | null
}): React.JSX.Element {
  return (
    <li>
      <button
        type="button"
        draggable
        onDragStart={dragRef(reference)}
        onClick={() => onAdd(reference)}
        aria-label={label}
        title={description}
        className={CARD}
      >
        <Grip />
        <span className="flex items-center gap-1.5">
          <KindIcon kind={kind} />
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
            {name}
            <span className="font-normal text-muted-foreground">{version}</span>
          </span>
          {badge}
          <Plus
            aria-hidden
            className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100"
          />
        </span>
        <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
          {description}
        </span>
        {data ? (
          <span className="truncate font-mono text-2xs text-muted-foreground">{data}</span>
        ) : null}
      </button>
    </li>
  )
}

export function RoleCard({
  role,
  variants,
  onAdd
}: {
  role: string
  variants: readonly string[]
  onAdd: (ref: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const reference = `${ROLE_PREFIX}${role}`
  return (
    <li>
      <button
        type="button"
        draggable
        onDragStart={dragRef(reference)}
        onClick={() => onAdd(reference)}
        aria-label={t('planner.workflows.palette.addRole', 'Add role {{value0}}', { value0: role })}
        title={t(
          'planner.workflows.palette.roleHint',
          'Adds a node whose step is chosen by variant when a task is created.'
        )}
        className={cn(CARD, 'border-dashed')}
      >
        <Grip />
        <span className="truncate text-[13px] font-medium">{role}</span>
        <span className="truncate font-mono text-2xs text-muted-foreground">
          {variants.join(' | ')}
        </span>
      </button>
    </li>
  )
}
