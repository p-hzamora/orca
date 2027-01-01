import { Columns3 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

/** Where a step or gate comes from in a task built from sub-workflows: its instance path as a breadcrumb, with the workflow version it runs. */
export function InstancePath({
  path,
  workflowRef,
  compact,
  className
}: {
  path: string
  workflowRef?: string
  compact?: boolean
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  if (path === '') {
    return null
  }
  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-0.5 font-mono text-2xs text-muted-foreground',
        className
      )}
      title={
        workflowRef
          ? t('planner.board.instanceTitleRef', 'In sub-workflow {{value0}} ({{value1}})', {
              value0: path,
              value1: workflowRef
            })
          : t('planner.board.instanceTitle', 'In sub-workflow {{value0}}', { value0: path })
      }
      aria-label={t('planner.board.instanceLabel', 'Sub-workflow {{value0}}', { value0: path })}
    >
      <Columns3 aria-hidden className="mr-0.5 size-3 shrink-0" />
      {path.split('.').map((part, i) => (
        // The path is a fixed sequence of names, not a reorderable list.
        <span key={`${i}:${part}`} className="flex min-w-0 items-center gap-0.5">
          {i > 0 ? (
            <span aria-hidden className="shrink-0 px-0.5 opacity-60">
              ›
            </span>
          ) : null}
          <span className="truncate">{part}</span>
        </span>
      ))}
      {workflowRef && !compact ? (
        <span className="ml-1 truncate opacity-70">{workflowRef}</span>
      ) : null}
    </span>
  )
}
