import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDraft } from '../domain/step-model'
import { AddButton, RemoveButton, Section } from './step-form-fields'

export function StepParamsSection({
  draft: d,
  set
}: {
  draft: StepDraft
  set: (patch: Partial<StepDraft>) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Section
      title={t('planner.steps.sectionParams', 'Parameters')}
      hint={t(
        'planner.steps.paramsHint',
        'Values a workflow can set per node (with:), shown to the executor.'
      )}
    >
      {d.params.map((p, i) => {
        const patch = (x: Partial<typeof p>): void =>
          set({ params: d.params.map((y, j) => (j === i ? { ...y, ...x } : y)) })
        return (
          <div
            // oxlint-disable-next-line react-doctor/no-array-index-as-key -- SAFETY: rows only append or remove and every field is controlled, so no state is tied to a row
            key={i}
            className="grid items-center gap-2 @lg/rail-page:grid-cols-[10rem_10rem_1fr_auto]"
          >
            <Input
              aria-label={t('planner.steps.paramName', 'Parameter {{value0}} name', {
                value0: i + 1
              })}
              value={p.name}
              variant="code"
              placeholder={t('planner.steps.example.runner', 'runner')}
              onChange={(e) => patch({ name: e.target.value })}
            />
            <Input
              aria-label={t('planner.steps.paramDefault', 'Parameter {{value0}} default', {
                value0: i + 1
              })}
              value={p.default}
              variant="code"
              placeholder={t('planner.steps.paramDefaultPlaceholder', 'default (empty: required)')}
              onChange={(e) => patch({ default: e.target.value })}
            />
            <Input
              aria-label={t('planner.steps.paramDescription', 'Parameter {{value0}} description', {
                value0: i + 1
              })}
              value={p.description}
              placeholder={t('planner.steps.paramDescriptionPlaceholder', 'What it controls')}
              onChange={(e) => patch({ description: e.target.value })}
            />
            <RemoveButton
              label={t('planner.steps.removeParam', 'Remove parameter {{value0}}', {
                value0: i + 1
              })}
              onClick={() => set({ params: d.params.filter((_, j) => j !== i) })}
            />
          </div>
        )
      })}
      <AddButton
        onClick={() => set({ params: [...d.params, { name: '', default: '', description: '' }] })}
      >
        {t('planner.steps.addParam', 'Add a parameter')}
      </AddButton>
    </Section>
  )
}
