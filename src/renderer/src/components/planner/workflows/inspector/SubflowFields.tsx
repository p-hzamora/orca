import { ArrowRight, ArrowLeftRight, Maximize2, Minimize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry, WorkflowShow } from '#shared/planner/planner-types'
import { OptionSelect } from '../../agents/OptionSelect'
import { SectionTitle } from '../../ui/SectionTitle'
import type { Draft, DraftNode } from '../model/model'
import { useState } from 'react'
import { useCli } from '../../lib/use-cli'
import { SwapList } from '../ui/StepPicker'
import { workflowRef, WORKFLOW_PREFIX } from '../model/subflow'
import { Labeled, Hint, Tags } from './parts'

const titled = (id: string): string => id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
const without = (all: Record<string, string>, key: string): Record<string, string> =>
  Object.fromEntries(Object.entries(all).filter(([k]) => k !== key))

/** A node that runs another workflow: its version, the inner parameters it binds, and the outputs it renames. */
export function SubflowFields({
  draft,
  node,
  workflows,
  steps,
  expanded,
  onToggle,
  update
}: {
  draft: Draft
  node: DraftNode
  workflows: WorkflowShow[]
  steps: StepDefinitionEntry[]
  expanded: boolean
  onToggle?: () => void
  update: (patch: Partial<DraftNode>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [swapping, setSwapping] = useState(false)
  const ref = workflowRef(node.uses) ?? ''
  const [id, pinned] = ref.split('@')
  const inner = useCli<WorkflowShow>(ref ? ['workflow', 'show', ref] : null)
  const entry = workflows.find((w) => w.workflow.id === id)
  const versions = entry?.versions ?? [Number(pinned)]
  const others = workflows.filter((w) => w.workflow.id !== draft.id)
  const shown = inner.data?.workflow
  const choose = (nextId: string, version: number): void => {
    const same = nextId === id
    update({
      uses: `${WORKFLOW_PREFIX}${nextId}@${version}`,
      label: node.label === titled(id) ? titled(nextId) : node.label,
      with: same ? node.with : {},
      outputs: same ? node.outputs : {}
    })
  }
  const setWith = (name: string, value: string): void => {
    const rest = without(node.with, name)
    update({ with: value ? { ...rest, [name]: value } : rest })
  }
  const setOutput = (name: string, value: string): void => {
    const rest = without(node.outputs, name)
    update({ outputs: value && value !== name ? { ...rest, [name]: value } : rest })
  }
  const forwards = Object.keys(draft.params).map((p) => `params.${p}`)
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <SectionTitle>{t('planner.workflows.inspector.workflow', 'Workflow')}</SectionTitle>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <OptionSelect
              aria-label={t('planner.workflows.inspector.subWorkflow', 'Sub-workflow')}
              value={id}
              onChange={(next) => {
                const w = workflows.find((x) => x.workflow.id === next)
                if (w) {
                  choose(w.workflow.id, w.workflow.version)
                }
              }}
              choices={others.map((w) => ({ value: w.workflow.id, label: w.workflow.id }))}
              emptyLabel={id}
            />
          </div>
          <div className="w-20 shrink-0">
            <OptionSelect
              aria-label={t('planner.workflows.inspector.version', 'Version')}
              value={pinned}
              onChange={(v) => v && choose(id, Number(v))}
              choices={versions.map((v) => ({ value: String(v), label: `@${v}` }))}
              emptyLabel={`@${pinned}`}
            />
          </div>
          <Button
            variant="ghost-muted"
            size="icon-sm"
            aria-label={t('planner.workflows.picker.swap', 'Swap step')}
            aria-expanded={swapping}
            onClick={() => setSwapping((s) => !s)}
          >
            <ArrowLeftRight />
          </Button>
        </div>
        {swapping ? (
          <SwapList
            node={node}
            steps={steps}
            workflows={others}
            workflowId={draft.id}
            onChange={update}
            onDone={() => setSwapping(false)}
          />
        ) : null}
        <p className="font-mono text-2xs text-muted-foreground">
          {t('planner.workflows.inspector.usesLine', 'uses: {{value0}}', { value0: node.uses })}
        </p>
        {shown ? <Hint>{shown.description}</Hint> : null}
        {onToggle ? (
          <Button variant="outline" size="sm" onClick={onToggle} aria-pressed={expanded}>
            {expanded ? <Minimize2 /> : <Maximize2 />}{' '}
            {expanded
              ? t('planner.workflows.inspector.collapse', 'Collapse')
              : t('planner.workflows.inspector.expand', 'Expand in place')}
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <SectionTitle>
          {t('planner.workflows.inspector.withParams', 'Parameters (with)')}
        </SectionTitle>
        {inner.error ? (
          <span className="text-xs text-destructive">{inner.error.message}</span>
        ) : null}
        {shown && Object.keys(shown.params).length === 0 ? <Tags items={[]} /> : null}
        <datalist id={`forward-${node.id}`}>
          {forwards.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
        {shown
          ? Object.entries(shown.params).map(([name, p]) => (
              <Labeled
                key={name}
                label={`${name}: ${p.type}${p.description ? ` · ${p.description}` : ''}`}
              >
                <Input
                  variant="code"
                  className="h-8"
                  list={`forward-${node.id}`}
                  placeholder={
                    p.default != null
                      ? t('planner.workflows.inspector.defaultIs', 'default {{value0}}', {
                          value0: p.default
                        })
                      : t('planner.workflows.inspector.required', 'required')
                  }
                  value={node.with[name] ?? ''}
                  onChange={(e) => setWith(name, e.target.value)}
                />
              </Labeled>
            ))
          : null}
        <Hint>
          {t(
            'planner.workflows.inspector.withHint',
            "A literal, or params.NAME to forward one of this workflow's parameters."
          )}
        </Hint>
      </div>

      {shown ? (
        <div className="flex flex-col gap-1.5">
          <SectionTitle>{t('planner.workflows.inspector.inputs', 'Inputs')}</SectionTitle>
          <Tags items={shown.inputs ?? []} />
          <SectionTitle>{t('planner.workflows.inspector.outputs', 'Outputs')}</SectionTitle>
          {(shown.outputs ?? []).length === 0 ? <Tags items={[]} /> : null}
          {(shown.outputs ?? []).map((name) => (
            <label key={name} className="flex items-center gap-2 text-xs">
              <span className="w-28 truncate font-mono">{name}</span>
              <ArrowRight aria-hidden className="size-3 text-muted-foreground" />
              <Input
                variant="code"
                aria-label={t('planner.workflows.inspector.publishAs', 'Publish {{value0}} as', {
                  value0: name
                })}
                className="h-7 flex-1"
                placeholder={name}
                value={node.outputs[name] ?? ''}
                onChange={(e) => setOutput(name, e.target.value)}
              />
            </label>
          ))}
        </div>
      ) : null}
    </>
  )
}
