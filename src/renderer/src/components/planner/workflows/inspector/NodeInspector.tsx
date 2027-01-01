import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../../agents/OptionSelect'
import { SectionTitle } from '../../ui/SectionTitle'
import {
  backEdges,
  nodeFromRole,
  removeNode,
  roleOf,
  rolesOf,
  stepOf,
  withStep,
  type DraftNode,
  NO_WORKFLOWS
} from '../model/model'
import { StepPicker } from '../ui/StepPicker'
import { Labeled, Hint, Tags, Heading } from './parts'
import { SettledBy } from './DecisionFields'
import { SubflowFields } from './SubflowFields'
import { RoleFields, WorkerFields } from './NodeFields'
import { NodeConnections } from './NodeConnections'
import { PromptFill } from './PromptFill'
import type { InspectorProps } from './Inspector'

export function NodeInspector({
  draft,
  node,
  steps,
  workflows = NO_WORKFLOWS,
  expanded = false,
  onToggle,
  onDraft,
  onClose,
  onEditStep,
  incomplete,
  onFillPrompt
}: InspectorProps & { node: DraftNode }): React.JSX.Element {
  const t = useTranslate()
  const step = stepOf(node, steps, draft.params)?.step
  const roles = rolesOf(steps)
  const role = roleOf(node.uses)
  const update = (patch: Partial<DraftNode>): void =>
    onDraft({
      ...draft,
      nodes: draft.nodes.map((n) => (n.id === node.id ? { ...n, ...patch } : n))
    })
  const loops =
    (node.kind === 'decision' || node.kind === 'approval') &&
    draft.edges.some(
      (e) => e.source === node.id && backEdges(draft).has(`${e.source}->${e.target}`)
    )

  return (
    <div className="flex flex-col gap-4">
      <Heading title={node.label} sub={`${node.id} · ${node.kind}`} onClose={onClose} />

      {incomplete && onFillPrompt ? (
        <PromptFill
          key={incomplete.step}
          kind={node.kind}
          incomplete={incomplete}
          onFillPrompt={onFillPrompt}
        />
      ) : null}

      <Labeled label={t('planner.workflows.inspector.label', 'Label')}>
        <Input value={node.label} onChange={(e) => update({ label: e.target.value })} />
      </Labeled>

      {node.kind === 'workflow' ? (
        <SubflowFields
          draft={draft}
          node={node}
          workflows={workflows}
          steps={steps}
          expanded={expanded}
          onToggle={onToggle && (() => onToggle(node.id))}
          update={update}
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          <SectionTitle>{t('planner.workflows.inspector.step', 'Step definition')}</SectionTitle>
          {node.kind === 'task' && roles.length > 0 ? (
            <OptionSelect
              aria-label={t('planner.workflows.inspector.runs', 'Runs')}
              value={role === null ? 'step' : 'role'}
              onChange={(next) => {
                if (next === 'role') {
                  const r = nodeFromRole(roles[0], [])
                  update({ uses: r.uses, variant: r.variant, with: {} })
                } else {
                  const pinned = step ?? steps.find((s) => s.step.kind === 'task')?.step
                  if (pinned) {
                    update(withStep(node, pinned))
                  }
                }
              }}
              choices={[
                {
                  value: 'step',
                  label: t('planner.workflows.inspector.pinnedStep', 'a pinned step')
                },
                {
                  value: 'role',
                  label: t('planner.workflows.inspector.roleByVariant', 'a role, by variant')
                }
              ]}
              emptyLabel=""
            />
          ) : null}
          {role === null ? (
            <StepPicker
              node={node}
              steps={steps}
              workflows={workflows.filter((w) => w.workflow.id !== draft.id)}
              onChange={(next) => update(next)}
              onEdit={onEditStep}
              workflowId={draft.id}
            />
          ) : (
            <RoleFields draft={draft} node={node} roles={roles} update={update} />
          )}
        </div>
      )}

      {node.kind === 'task' || node.kind === 'decision' ? (
        <WorkerFields
          key={node.id}
          worker={node.worker}
          step={step?.worker}
          onChange={(worker) => update({ worker })}
        />
      ) : null}

      {node.kind === 'task' && step ? (
        <>
          <div className="flex flex-col gap-1.5">
            <SectionTitle>{t('planner.workflows.inspector.inputs', 'Inputs')}</SectionTitle>
            <Tags items={step.inputs} />
            <SectionTitle>{t('planner.workflows.inspector.outputs', 'Outputs')}</SectionTitle>
            <Tags items={step.outputs} />
          </div>
          <div className="flex flex-col gap-1.5">
            <SectionTitle>{t('planner.workflows.inspector.doneWhen', 'Done when')}</SectionTitle>
            <ol className="list-decimal space-y-1 pl-5 text-xs leading-snug">
              {step.done_when.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ol>
          </div>
        </>
      ) : null}

      {node.kind === 'decision' ? (
        <SettledBy
          node={node}
          branches={draft.edges.filter((e) => e.source === node.id).map((e) => e.label ?? e.target)}
          prompt={step?.prompt}
          onChange={update}
        />
      ) : null}

      {loops ? (
        <Labeled label={t('planner.workflows.inspector.loopLimit', 'Loop limit')}>
          <Input
            type="number"
            min={1}
            className="w-24"
            placeholder="3"
            value={node.maxLoops ?? ''}
            onChange={(e) =>
              update({ maxLoops: e.target.value ? Math.max(1, Number(e.target.value)) : null })
            }
          />
          <Hint>
            {t(
              'planner.workflows.inspector.loopHint',
              'How many times the loop branch may send the work back before it must take another branch.'
            )}
          </Hint>
        </Labeled>
      ) : null}

      <NodeConnections draft={draft} node={node} onDraft={onDraft} />

      <Button
        variant="destructive-chip"
        size="sm"
        onClick={() => {
          onDraft(removeNode(draft, node.id))
          onClose()
        }}
      >
        <Trash2 /> {t('planner.workflows.inspector.removeNode', 'Remove node')}
      </Button>
    </div>
  )
}
