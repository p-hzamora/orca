import { useTranslate } from '@/i18n/use-translate'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import { agentModels } from '../planner/agent-models'
import { OptionSelect, type OptionSelectProps } from './OptionSelect'

type SelectProps = OptionSelectProps & { models: OrcaModels | undefined }

/** The agents Orca can launch. */
export function WorkerSelect({ models, ...props }: SelectProps): React.JSX.Element {
  const t = useTranslate()
  return (
    <OptionSelect
      {...props}
      loading={models === undefined}
      emptyLabel={t('planner.agents.defaultWorker', 'Default worker')}
      choices={(models?.agents ?? []).map((a) => ({ value: a.id, label: a.id }))}
    />
  )
}

/** The models Orca lists for `worker`. */
export function ModelSelect({
  models,
  worker,
  ...props
}: SelectProps & { worker?: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <OptionSelect
      {...props}
      loading={models === undefined}
      emptyLabel={t('planner.agents.defaultModel', 'Default model')}
      choices={agentModels(models, worker ?? '').map((m) => ({
        value: m.id,
        label: `${m.label} (${m.id})`
      }))}
    />
  )
}

/** The efforts the chosen model takes. */
export function EffortSelect({
  models,
  worker,
  model,
  ...props
}: SelectProps & { worker?: string; model?: string }): React.JSX.Element {
  const t = useTranslate()
  const efforts = agentModels(models, worker ?? '').find((m) => m.id === model)?.efforts ?? []
  return (
    <OptionSelect
      {...props}
      loading={models === undefined}
      emptyLabel={t('planner.agents.defaultEffort', 'Default effort')}
      choices={efforts.map((e) => ({ value: e, label: e }))}
    />
  )
}
