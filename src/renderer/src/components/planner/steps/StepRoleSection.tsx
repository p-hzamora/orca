import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDraft } from '../domain/step-model'
import { Field, Section } from './step-form-fields'

export function StepRoleSection({
  draft: d,
  set,
  bad
}: {
  draft: StepDraft
  set: (patch: Partial<StepDraft>) => void
  /** Whether to show the named problem now. */
  bad: (name: string) => boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Section
      title={t('planner.steps.sectionRole', 'Role and variant')}
      hint={t(
        'planner.steps.roleHint',
        'Steps that share a role are interchangeable: a workflow asks for the role and the task picks the variant. Give both or neither; variants need the same inputs and outputs.'
      )}
    >
      <div className="grid gap-3 @lg/rail-page:grid-cols-2">
        <Field
          label={t('planner.steps.role', 'Role (implements)')}
          error={
            bad('rolePair') || bad('roleFormat')
              ? t(
                  'planner.steps.problem.rolePair',
                  'Role and variant go together: give both or neither'
                )
              : undefined
          }
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              name="implements"
              value={d.implements}
              variant="code"
              placeholder={t('planner.steps.example.writeCode', 'write-code')}
              aria-invalid={bad('rolePair') || bad('roleFormat') || undefined}
              aria-describedby={describedBy}
              onChange={(e) => set({ implements: e.target.value })}
            />
          )}
        </Field>
        <Field
          label={t('planner.steps.variant', 'Variant')}
          error={
            bad('variantFormat')
              ? t(
                  'planner.steps.problem.variantFormat',
                  'Variant: lowercase letters, digits and dashes, starting with a letter'
                )
              : undefined
          }
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              name="variant"
              value={d.variant}
              variant="code"
              placeholder={t('planner.steps.example.python', 'python')}
              aria-invalid={bad('rolePair') || bad('variantFormat') || undefined}
              aria-describedby={describedBy}
              onChange={(e) => set({ variant: e.target.value })}
            />
          )}
        </Field>
      </div>
    </Section>
  )
}
