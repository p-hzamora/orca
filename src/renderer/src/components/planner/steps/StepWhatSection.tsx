import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { KIND_VALUES, PROFILE_VALUES, STEP_ID, type StepDraft } from '../domain/step-model'
import { ChoiceSelect, Field, Section } from './step-form-fields'

export function StepWhatSection({
  draft: d,
  set,
  bad,
  locked,
  layer,
  onLayerChange
}: {
  draft: StepDraft
  set: (patch: Partial<StepDraft>) => void
  /** Whether to show the named problem now. */
  bad: (name: string) => boolean
  locked: boolean
  layer: 'project' | 'user' | undefined
  onLayerChange: ((layer: 'project' | 'user') => void) | undefined
}): React.JSX.Element {
  const t = useTranslate()
  const step = d.kind === 'task'
  return (
    <Section title={t('planner.steps.sectionWhat', 'What it does')}>
      <div className="grid gap-3 @lg/rail-page:grid-cols-[1fr_9rem_9rem]">
        <Field
          label={t('planner.steps.id', 'ID')}
          hint={
            locked
              ? t('planner.steps.idLocked', 'Workflows refer to the step by its ID.')
              : t('planner.steps.idHint', 'lowercase-with-dashes')
          }
          error={
            bad('id')
              ? t(
                  'planner.steps.problem.id',
                  'ID: lowercase letters, digits and dashes, starting with a letter'
                )
              : undefined
          }
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              name="id"
              required
              pattern={STEP_ID.source}
              value={d.id}
              disabled={locked}
              aria-invalid={bad('id') || undefined}
              aria-describedby={describedBy}
              variant="code"
              placeholder={t('planner.steps.example.specify', 'specify')}
              onChange={(e) => set({ id: e.target.value })}
            />
          )}
        </Field>
        <Field label={t('planner.steps.kind', 'Kind')}>
          {({ id }) => (
            <ChoiceSelect
              id={id}
              value={d.kind}
              disabled={locked}
              choices={[
                { value: 'task', label: t('planner.steps.kindStep', 'Step') },
                { value: 'decision', label: t('planner.steps.kindDecision', 'Decision') },
                { value: 'approval', label: t('planner.steps.kindApproval', 'Approval') }
              ]}
              onChange={(value) => {
                const kind = KIND_VALUES.find((k) => k === value) ?? d.kind
                set({ kind, profile: kind === 'task' ? d.profile : null })
              }}
            />
          )}
        </Field>
        {step ? (
          <Field label={t('planner.steps.profile', 'Profile')}>
            {({ id }) => (
              <ChoiceSelect
                id={id}
                value={d.profile ?? 'none'}
                choices={[
                  { value: 'none', label: t('planner.steps.profilePlain', 'Plain work') },
                  { value: 'research', label: t('planner.steps.profileResearch', 'Research') },
                  { value: 'review', label: t('planner.steps.profileReview', 'Review') },
                  { value: 'verify', label: t('planner.steps.profileVerify', 'Verify') }
                ]}
                onChange={(v) => set({ profile: PROFILE_VALUES.find((p) => p === v) ?? null })}
              />
            )}
          </Field>
        ) : null}
      </div>
      <Field
        label={t('planner.steps.description', 'Description')}
        hint={t(
          'planner.steps.descriptionHint',
          'One line: what the step achieves. It becomes the step’s objective.'
        )}
        error={
          bad('description')
            ? t('planner.steps.problem.description', 'Description is required')
            : undefined
        }
      >
        {({ id, describedBy }) => (
          <Input
            id={id}
            name="description"
            required
            value={d.description}
            aria-invalid={bad('description') || undefined}
            aria-describedby={describedBy}
            onChange={(e) => set({ description: e.target.value })}
          />
        )}
      </Field>
      {layer && onLayerChange ? (
        <Field
          label={t('planner.steps.store', 'Store')}
          hint={t(
            'planner.steps.storeHint',
            'Project steps live in this repository; user steps are shared by every project.'
          )}
          className="@lg/rail-page:w-72"
        >
          {({ id }) => (
            <ChoiceSelect
              id={id}
              value={layer}
              choices={[
                {
                  value: 'project',
                  label: t('planner.steps.storeProject', 'This project (.orca-planner)')
                },
                { value: 'user', label: t('planner.steps.storeUser', 'User (~/.orca-planner)') }
              ]}
              onChange={(v) => onLayerChange(v === 'user' ? 'user' : 'project')}
            />
          )}
        </Field>
      ) : null}
    </Section>
  )
}
