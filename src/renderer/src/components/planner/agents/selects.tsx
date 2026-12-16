import { useTranslate } from '@/i18n/use-translate'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import { agentModels } from '../planner/agent-models'
import { OptionSelect, type OptionSelectProps } from './OptionSelect'

type SelectProps = OptionSelectProps & { models: OrcaModels | undefined }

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
