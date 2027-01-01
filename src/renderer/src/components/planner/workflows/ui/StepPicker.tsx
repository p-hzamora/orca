/**
 * The inspector's step selector: the node's step as a card, its versions as a segmented
 * control, and a searchable list to swap in another step of the same kind (the shape on
 * the canvas fixes the kind, so only those fit).
 */
import { ArrowLeftRight, Check, PencilLine, Search } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry, WorkflowShow } from '#shared/planner/planner-types'
import { cn } from '@/lib/class-names'
import { shownRef } from '../../domain/step-ref'
import { NO_WORKFLOWS, withStep, withWorkflow, type DraftNode } from '../model/model'
import {
  dataLine,
  KindIcon,
  matchesStep,
  matchesWorkflow,
  ProfileBadge
} from '../../domain/StepBits'

type Props = {
  node: DraftNode
  steps: StepDefinitionEntry[]
  workflows?: WorkflowShow[]
  /** The workflow at hand: its own steps are offered, those of other workflows are not. */
  workflowId: string
  onChange: (node: DraftNode) => void
  onEdit?: (stepRef: string) => void
}

export function StepPicker({
  node,
  steps,
  workflows = NO_WORKFLOWS,
  workflowId,
  onChange,
  onEdit
}: Props): React.JSX.Element {
  const t = useTranslate()
  const [swapping, setSwapping] = useState(false)
  const [stepId, pinned] = node.uses.split('@')
  const entry = steps.find((s) => s.step.id === stepId)
  const version = Number(pinned)
  const versions = entry?.versions ?? [version]
  const latest = Math.max(...versions)

  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-md border border-border bg-card p-2.5">
        <div className="flex items-center gap-1.5">
          <KindIcon kind={node.kind} />
          <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{stepId}</span>
          <ProfileBadge profile={entry?.step.profile} />
          {entry && onEdit && (
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={t('planner.workflows.picker.edit', 'Edit step')}
              title={t('planner.workflows.picker.editTitle', 'Edit this step')}
              onClick={() => onEdit(node.uses)}
            >
              <PencilLine />
            </Button>
          )}
          <Button
            variant="ghost-muted"
            size="icon-xs"
            aria-label={t('planner.workflows.picker.swap', 'Swap step')}
            aria-expanded={swapping}
            title={t('planner.workflows.picker.swapTitle', 'Use another {{value0}} step', {
              value0: node.kind
            })}
            onClick={() => setSwapping((s) => !s)}
          >
            <ArrowLeftRight />
          </Button>
        </div>
        {entry && (
          <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/90">
            {entry.step.description}
          </p>
        )}
        {!entry && (
          <p className="mt-1.5 text-xs text-destructive">
            {t('planner.workflows.picker.missing', 'This step is not in the workflow store.')}
          </p>
        )}

        {versions.length > 1 ? (
          <div
            role="group"
            aria-label={t('planner.workflows.picker.version', 'Step definition version')}
            className="mt-2.5 flex flex-wrap gap-1"
          >
            {versions.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={v === version}
                onClick={() => onChange({ ...node, uses: `${stepId}@${v}` })}
                className={cn(
                  'flex h-6 items-center gap-1 rounded-md border px-2 font-mono text-[11px] transition-colors',
                  v === version
                    ? 'border-callout-note/50 bg-callout-note/15 text-foreground'
                    : 'border-border text-muted-foreground hover:bg-accent/50 hover:text-foreground'
                )}
              >
                v{v}
                {v === latest && versions.length > 1 && (
                  <span className="font-sans text-[10px] opacity-70">
                    {t('planner.workflows.picker.latest', 'latest')}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : null}
        {version !== latest && (
          <p className="mt-1.5 text-[11px] text-status-warning">
            {t('planner.workflows.picker.newer', 'A newer version, v{{value0}}, exists.', {
              value0: latest
            })}
          </p>
        )}
      </div>

      {swapping && (
        <SwapList
          node={node}
          steps={steps}
          workflows={workflows}
          workflowId={workflowId}
          onChange={onChange}
          onDone={() => setSwapping(false)}
        />
      )}
    </div>
  )
}

const SHOWN_KEYS = ['all', 'steps', 'workflows'] as const
type Shown = (typeof SHOWN_KEYS)[number]

/** What a node can be swapped for: steps of its kind and, for a step or sub-workflow, saved workflows. */
export function SwapList({
  node,
  steps,
  workflows = NO_WORKFLOWS,
  workflowId,
  onChange,
  onDone
}: Omit<Props, 'onEdit'> & { onDone: () => void }): React.JSX.Element {
  const t = useTranslate()
  const shownLabel: Record<Shown, string> = {
    all: t('planner.workflows.picker.all', 'All'),
    steps: t('planner.workflows.picker.steps', 'Steps'),
    workflows: t('planner.workflows.picker.workflows', 'Workflows')
  }
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState<Shown>('all')
  const [current] = node.uses.replace(/^workflow:/, '').split('@')
  // A sub-workflow draws as its own shape, so it only trades places with a step.
  const kind = node.kind === 'workflow' ? 'task' : node.kind
  const mixed = kind === 'task'
  const others =
    mixed && shown === 'workflows'
      ? []
      : steps.filter(
          (s) =>
            s.step.kind === kind &&
            (!s.owner || s.owner === workflowId) &&
            (node.kind === 'workflow' || s.step.id !== current) &&
            matchesStep(s.step, query)
        )
  const flows =
    !mixed || shown === 'steps'
      ? []
      : workflows.filter(
          (w) =>
            !(node.kind === 'workflow' && w.workflow.id === current) && matchesWorkflow(w, query)
        )
  const what = !mixed
    ? t('planner.workflows.picker.whatKind', '{{value0}} step', { value0: kind })
    : shown === 'all'
      ? t('planner.workflows.picker.whatAll', 'step definition or workflow')
      : shown === 'steps'
        ? t('planner.workflows.picker.whatStep', 'step definition')
        : t('planner.workflows.picker.whatWorkflow', 'workflow')
  const pick = (next: DraftNode) => (onChange(next), onDone())

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-border bg-popover p-2">
      <label className="relative">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground"
        />
        <Input
          inset="leadingIcon"
          autoFocus
          className="h-8"
          aria-label={t('planner.workflows.picker.other', 'Other {{value0}}s', { value0: what })}
          placeholder={t('planner.workflows.picker.other', 'Other {{value0}}s', { value0: what })}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {mixed && (
        <div
          role="group"
          aria-label={t('planner.workflows.picker.show', 'Show')}
          className="flex gap-1"
        >
          {SHOWN_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={shown === key}
              onClick={() => setShown(key)}
              className={cn(
                'h-6 rounded-md border px-2 text-[11px] transition-colors',
                shown === key
                  ? 'border-input bg-accent text-foreground'
                  : 'border-transparent text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              )}
            >
              {shownLabel[key]}
            </button>
          ))}
        </div>
      )}
      <ul className="flex max-h-56 flex-col gap-0.5 overflow-y-auto scrollbar-sleek">
        {others.length === 0 && flows.length === 0 && (
          <li className="px-2 py-1.5 text-xs text-muted-foreground">
            {t('planner.workflows.picker.none', 'No other {{value0}}.', { value0: what })}
          </li>
        )}
        {flows.map((w) => (
          <li key={`workflow:${w.workflow.id}`}>
            <button
              type="button"
              onClick={() => pick(withWorkflow(node, w))}
              className="flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent/50"
            >
              <span className="flex items-center gap-1.5">
                <KindIcon kind="workflow" />
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">
                  {w.workflow.id}
                  <span className="text-muted-foreground">@{w.workflow.version}</span>
                </span>
                <span className="shrink-0 rounded-sm border border-input px-1 text-[10px] text-muted-foreground">
                  {t('planner.workflows.picker.workflowTag', 'workflow')}
                </span>
              </span>
              <span className="line-clamp-1 text-[11.5px] text-muted-foreground">
                {w.workflow.description}
              </span>
            </button>
          </li>
        ))}
        {others.map(({ step }) => (
          <li key={step.id}>
            <button
              type="button"
              onClick={() => pick(withStep(node, step))}
              className="flex w-full flex-col gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent/50"
            >
              <span className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]">
                  {step.id}
                  <span className="text-muted-foreground">
                    {shownRef(`${step.id}@${step.version}`, steps).slice(step.id.length)}
                  </span>
                </span>
                <ProfileBadge profile={step.profile} />
              </span>
              <span className="line-clamp-1 text-[11.5px] text-muted-foreground">
                {step.description}
              </span>
              {dataLine(step) && (
                <span className="truncate font-mono text-[10.5px] text-muted-foreground/80">
                  {dataLine(step)}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-1 px-1 text-[11px] text-muted-foreground">
        <Check className="size-3" />{' '}
        {t('planner.workflows.picker.keeps', "Keeps the node's ID and connections.")}
      </p>
    </div>
  )
}
