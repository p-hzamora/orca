import { useTranslate } from '@/i18n/use-translate'
import { OptionSelect } from '../../agents/OptionSelect'
import { SectionTitle } from '../../ui/SectionTitle'
import { nodeFromRole, roleOf, type Draft, type DraftNode, type Role } from '../model/model'
import type { Worker } from '#shared/planner/planner-types'
import { WorkerField } from '../../agents'
import { useOrcaModels } from '../../lib/use-orca-models'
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

/** The model that runs this node in this workflow; it wins over what an older step suggests. */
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
  const models = useOrcaModels()
  return (
    <div className="flex flex-col gap-1.5">
      <SectionTitle>{t('planner.workflows.inspector.model', 'Model')}</SectionTitle>
      <WorkerField
        emptyLabel={
          step?.model
            ? t('planner.workflows.inspector.stepModel', "Step's own ({{value0}})", {
                value0: step.model
              })
            : t('planner.workflows.inspector.planModel', "The plan's default")
        }
        value={worker}
        models={models}
        onChange={onChange}
      />
      <Hint>
        {t(
          'planner.workflows.inspector.modelHint',
          'Who runs this step in this workflow. A plan can pick another model until the step starts.'
        )}
      </Hint>
    </div>
  )
}
