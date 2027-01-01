import { agentOfModel } from '#shared/planner/model-agent'
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { Worker } from '#shared/planner/planner-types'
import { WorkerPicker } from './WorkerPicker'

/** The agent picker over a stored worker, which names a model and an effort but no agent. */
export function WorkerField({
  value,
  models,
  emptyLabel,
  required = false,
  onChange
}: {
  value: Worker | null | undefined
  models: OrcaModels | undefined
  /** What runs when nothing is chosen. */
  emptyLabel: string
  required?: boolean
  onChange: (next: Worker | null) => void
}): React.JSX.Element {
  const model = value?.model ?? null
  const agent = model ? agentOfModel(models, model) : undefined
  // Without a known agent the picker cannot show the choice, so its label does.
  const unknown = agent ? '' : [model, value?.effort].filter(Boolean).join(' · ')
  return (
    <WorkerPicker
      required={required}
      emptyLabel={unknown || emptyLabel}
      value={{ worker: agent ?? null, model, effort: value?.effort ?? null }}
      onChange={(next) => {
        // An agent picked without a model takes its first one: only models are stored.
        const picked = next.model ?? models?.agents.find((a) => a.id === next.worker)?.models[0]?.id
        if (picked) {
          onChange({ model: picked, effort: next.effort })
        } else if (!next.worker) {
          onChange(null)
        }
      }}
    />
  )
}
