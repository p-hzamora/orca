import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { roleLabel, stepWorker, workerLabel, type Card, type ColumnSpec } from './board'
import { InstancePath } from './InstancePath'

/** One step or gate: a single button that opens its drawer. Status is the column heading plus the dot. */
export function StepCard({
  card,
  column,
  instances,
  active,
  onOpen
}: {
  card: Card
  column: ColumnSpec
  instances: Readonly<Record<string, string>> | undefined
  active: boolean
  onOpen: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const who =
    card.type === 'step'
      ? card.skipped
        ? t('planner.board.skipped', 'skipped by decision')
        : (card.step.attempts.at(-1)?.worker.split(' ')[0] ??
          t('planner.board.unassigned', 'unassigned'))
      : card.gate.kind === 'decision' && card.gate.decider === 'agent'
        ? t('planner.board.agentDecides', 'agent decides')
        : card.gate.kind === 'approval'
          ? t('planner.board.approval', 'approval')
          : t('planner.board.decision', 'decision')
  const checks = card.type === 'step' ? card.step.spec.criteria.length : 0
  const meta =
    card.type === 'step'
      ? t('planner.board.checks', '{{count}} checks', {
          count: checks,
          defaultValue_one: '{{count}} check'
        })
      : (card.gate.resolution ?? t('planner.board.open', 'open'))
  const step = card.type === 'step' ? card.step.spec.step_definition : null
  const worker = card.type === 'step' ? workerLabel(stepWorker(card.step)) : null
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        className={cn(
          'flex w-full flex-col gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-2 text-left text-xs outline-none transition-colors hover:border-input hover:bg-muted/70 focus-visible:ring-[3px] focus-visible:ring-ring/50',
          card.type === 'gate' && 'border-l-[3px] border-l-agent-question',
          card.skipped && 'opacity-50',
          active && 'border-ring'
        )}
      >
        <InstancePath path={card.instance} workflowRef={instances?.[card.instance]} compact />
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', column.dotClass)} />
          <span className="min-w-0 break-words">{card.label}</span>
        </span>
        {step ? (
          <span className="font-mono text-2xs break-words text-muted-foreground">
            {card.type === 'step' ? (roleLabel(card.step.spec) ?? step) : step}
          </span>
        ) : null}
        {worker ? <span className="font-mono text-2xs text-muted-foreground">{worker}</span> : null}
        <span className="flex justify-between gap-2 text-2xs text-muted-foreground">
          <span className="truncate">{who}</span>
          <span className="shrink-0">{meta}</span>
        </span>
      </button>
    </li>
  )
}
