import { useId } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { agentOfModel } from '#shared/planner/model-agent'
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { Worker } from '#shared/planner/planner-types'
import { useOrcaModels } from '../lib/use-orca-models'
import { WorkerPicker } from './WorkerPicker'

function AgentField({
  label,
  value,
  models,
  required,
  onChange
}: {
  label: string
  value: Worker | null
  models: OrcaModels | undefined
  required: boolean
  onChange: (next: Worker | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const model = value?.model ?? null
  const agent = model ? agentOfModel(models, model) : undefined
  const projectDefault = t('planner.agents.projectDefault', 'Project default')
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <WorkerPicker
        required={required}
        emptyLabel={agent ? projectDefault : (model ?? projectDefault)}
        value={{
          worker: agent ?? null,
          model,
          effort: value?.effort ?? null
        }}
        onChange={(next) => {
          // An agent picked without a model takes its first one: the plan stores models only.
          const picked =
            next.model ?? models?.agents.find((a) => a.id === next.worker)?.models[0]?.id
          if (picked) {
            onChange({ model: picked, effort: next.effort })
          } else if (!next.worker) {
            onChange(null)
          }
        }}
      />
    </div>
  )
}

/** The two default agents of a plan: one for its coordinators, one for its steps. */
export function DefaultAgentFields({
  coordinator,
  worker,
  disabled = false,
  required = false,
  project,
  onChange
}: {
  coordinator: Worker | null
  worker: Worker | null
  disabled?: boolean
  /** Both agents must stay chosen, so there is no "Project default" row. */
  required?: boolean
  project?: string
  onChange: (next: { coordinator: Worker | null; worker: Worker | null }) => void
}): React.JSX.Element {
  const t = useTranslate()
  const titleId = useId()
  const models = useOrcaModels(project)
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      inert={disabled}
      className="flex min-w-0 flex-col gap-2"
    >
      <div className="flex flex-col gap-0.5">
        <span id={titleId} className="text-sm font-medium">
          {t('planner.agents.defaultsTitle', 'Default agents')}
        </span>
        <p className="text-xs text-muted-foreground">
          {t(
            'planner.agents.defaultsHint',
            'Used by every coordinator and by each step without its own agent.'
          )}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <AgentField
          label={t('planner.agents.coordinator', 'Coordinator')}
          value={coordinator}
          models={models}
          required={required}
          onChange={(next) => onChange({ coordinator: next, worker })}
        />
        <AgentField
          label={t('planner.agents.steps', 'Steps')}
          value={worker}
          models={models}
          required={required}
          onChange={(next) => onChange({ coordinator, worker: next })}
        />
      </div>
    </div>
  )
}
