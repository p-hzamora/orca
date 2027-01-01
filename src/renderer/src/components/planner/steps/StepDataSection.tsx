import { useTranslate } from '@/i18n/use-translate'
import type { StepDraft } from '../domain/step-model'
import { Field, Section } from './step-form-fields'
import { TagInput } from './TagInput'

export function StepDataSection({
  draft: d,
  set
}: {
  draft: StepDraft
  set: (patch: Partial<StepDraft>) => void
}): React.JSX.Element {
  const t = useTranslate()
  const step = d.kind === 'task'
  return (
    <Section
      title={t('planner.steps.sectionData', 'Data')}
      hint={t(
        'planner.steps.dataHint',
        'Inputs are outputs of earlier steps (or request); outputs are what this step hands back by name.'
      )}
    >
      <div className="grid gap-3 @lg/rail-page:grid-cols-2">
        <Field label={t('planner.steps.inputs', 'Inputs')}>
          {({ id }) => (
            <TagInput
              id={id}
              label={t('planner.steps.inputs', 'Inputs')}
              values={d.inputs}
              onChange={(inputs) => set({ inputs })}
              placeholder={t('planner.steps.example.request', 'request')}
            />
          )}
        </Field>
        <Field label={t('planner.steps.outputs', 'Outputs')}>
          {({ id }) => (
            <TagInput
              id={id}
              label={t('planner.steps.outputs', 'Outputs')}
              values={d.outputs}
              onChange={(outputs) => set({ outputs })}
              placeholder={t('planner.steps.example.specification', 'specification')}
            />
          )}
        </Field>
        {step ? (
          <>
            <Field
              label={t('planner.steps.writes', 'May change')}
              hint={t(
                'planner.steps.writesHint',
                'Paths the step may write; steps that share a path never run at once.'
              )}
            >
              {({ id }) => (
                <TagInput
                  id={id}
                  label={t('planner.steps.writes', 'May change')}
                  values={d.writes}
                  onChange={(writes) => set({ writes })}
                  placeholder={t('planner.steps.example.srcGlob', 'src/**')}
                />
              )}
            </Field>
            <Field label={t('planner.steps.readsForbidden', 'Must not read')}>
              {({ id }) => (
                <TagInput
                  id={id}
                  label={t('planner.steps.readsForbidden', 'Must not read')}
                  values={d.readsForbidden}
                  onChange={(readsForbidden) => set({ readsForbidden })}
                  placeholder={t('planner.steps.example.srcGlob', 'src/**')}
                />
              )}
            </Field>
          </>
        ) : null}
      </div>
    </Section>
  )
}
