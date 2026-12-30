import { PencilLine } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { KindIcon } from '../../domain/StepBits'
import { roleOf, type Draft } from '../model/model'

/** The steps of the workflow on screen: click one to see its node, or edit the step itself. */
export function WorkflowSteps({
  draft,
  steps,
  query,
  selected,
  onSelect,
  onEditStep
}: {
  draft: Draft | null
  steps: readonly StepDefinitionEntry[]
  query: string
  selected: string | null
  onSelect: (nodeId: string) => void
  onEditStep: (stepRef: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const needle = query.trim().toLowerCase()
  const nodes = (draft?.nodes ?? []).filter(
    (n) =>
      n.kind !== 'workflow' &&
      roleOf(n.uses) === null &&
      `${n.label} ${n.uses}`.toLowerCase().includes(needle)
  )
  if (nodes.length === 0) {
    return (
      <p className="px-1 py-2 text-xs text-muted-foreground">
        {needle
          ? t('planner.workflows.palette.empty', 'Nothing matches.')
          : t('planner.workflows.palette.noSteps', 'This workflow has no steps yet.')}
      </p>
    )
  }
  return (
    <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto scrollbar-sleek">
      {nodes.map((node) => {
        const id = node.uses.split('@')[0]
        const entry = steps.find((e) => e.step.id === id)
        return (
          <li key={node.id} className="group/step relative">
            <button
              type="button"
              aria-current={node.id === selected ? 'true' : undefined}
              onClick={() => onSelect(node.id)}
              className={cn(
                'flex w-full min-w-0 flex-col gap-0.5 rounded-md px-2 py-1.5 pr-9 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
                node.id === selected && 'bg-accent'
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <KindIcon kind={node.kind} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                  {node.label}
                </span>
                {entry && !entry.owner && entry.pinned_by.length > 0 ? (
                  <Badge variant="secondary">{t('planner.steps.shared', 'shared')}</Badge>
                ) : null}
              </span>
              <span className="truncate font-mono text-2xs text-muted-foreground">{id}</span>
            </button>
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-xs"
              className="absolute top-1.5 right-1.5"
              aria-label={t('planner.workflows.palette.editStep', 'Edit step {{value0}}', {
                value0: id
              })}
              onClick={() => onEditStep(node.uses)}
            >
              <PencilLine />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
