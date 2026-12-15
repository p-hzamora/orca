import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../../agents/OptionSelect'
import { SectionTitle } from '../../planner/drawer-parts'
import { nodeFromRole, roleOf, type Draft, type DraftNode, type Role } from '../model'
import { useEffect, useState } from 'react'
import type { OrcaModels } from '../../../../../../shared/planner/planner-channels'
import type { Worker } from '../../../../../../shared/planner/planner-types'
import { EffortSelect, ModelSelect } from '../../agents'
import { listOrcaModels } from '../../lib/orca'
import { Labeled, Hint } from './parts'

/** The role and variant of a late-bound node: a literal, or one of the workflow's str parameters. */
export function RoleFields({
  draft,
  node,
  roles,
  update
}: {
  draft: Draft
  node: DraftNode
  roles: Role[]
  update: (patch: Partial<DraftNode>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const role = roleOf(node.uses) ?? ''
  const variants = roles.find((r) => r.role === role)?.variants ?? []
  const forwards = Object.entries(draft.params)
    .filter(([, p]) => p.type === 'str')
    .map(([name]) => `params.${name}`)
  const known = [...variants, ...forwards]
  return (
    <div className="flex flex-col gap-2">
      <Labeled label={t('planner.workflows.inspector.role', 'Role')}>
        <OptionSelect
          value={role}
          onChange={(next) => {
            const r = roles.find((x) => x.role === next)
            if (r) {
              update({ uses: nodeFromRole(r, []).uses, variant: r.variants[0] })
            }
          }}
          choices={roles.map((r) => ({ value: r.role, label: r.role }))}
          emptyLabel={role}
        />
      </Labeled>
      <Labeled label={t('planner.workflows.inspector.variant', 'Variant')}>
        <OptionSelect
          value={node.variant ?? null}
          onChange={(v) => update({ variant: v })}
          choices={known.map((v) => ({ value: v, label: v }))}
          emptyLabel={t('planner.workflows.inspector.choose', 'choose…')}
        />
      </Labeled>
      <p className="font-mono text-2xs text-muted-foreground">
        {t('planner.workflows.inspector.usesLine', 'uses: {{value0}}', { value0: node.uses })}
      </p>
    </div>
  )
}

/** Who should run this node: replaces the step's worker suggestion as a whole. */
export function WorkerFields({
  worker,
  step,
  onChange
}: {
  worker?: Worker | null
  step?: Worker | null
  onChange: (w: Worker | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [models, setModels] = useState<OrcaModels | undefined>()
  useEffect(() => {
    let live = true
    listOrcaModels().then(
      (list) => live && setModels(list),
      () => live && setModels({ agents: [] })
    )
    return () => {
      live = false
    }
  }, [])
  const set = (patch: Worker): void => {
    const next = { ...worker, ...patch }
    onChange(next.model || next.effort ? next : null)
  }
  return (
    <div className="flex flex-col gap-1.5">
      <SectionTitle>
        {t('planner.workflows.inspector.workerOverride', 'Worker override')}
      </SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <Labeled label={t('planner.workflows.inspector.model', 'Model')}>
          <ModelSelect
            aria-label={t('planner.workflows.inspector.workerModel', 'Worker override model')}
            models={models}
            value={worker?.model ?? null}
            onChange={(model) => set({ model, effort: null })}
          />
        </Labeled>
        <Labeled label={t('planner.workflows.inspector.effort', 'Effort')}>
          <EffortSelect
            aria-label={t('planner.workflows.inspector.workerEffort', 'Worker override effort')}
            models={models}
            model={worker?.model ?? ''}
            value={worker?.effort ?? null}
            onChange={(effort) => set({ effort })}
          />
        </Labeled>
      </div>
      <Hint>
        {step?.model
          ? t('planner.workflows.inspector.stepWorker', 'The step suggests {{value0}}. ', {
              value0: step.model
            })
          : ''}
        {t(
          'planner.workflows.inspector.workerHint',
          "Replaces the step's worker as a whole. `orca dispatch` flags win over both."
        )}
      </Hint>
    </div>
  )
}
