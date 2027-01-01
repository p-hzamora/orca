import { useTranslate } from '@/i18n/use-translate'
import type { Catalog } from '#shared/planner/planner-types'
import { Button } from '@/components/ui/button'
import { MentionTextarea, type CatalogStatus } from '../mentions'
import { catalogueNames, type StepDraft } from '../domain/step-model'
import { Field, Section } from './step-form-fields'
import { RequiredFromPrompt } from './RequiredFromPrompt'
import { StepFormLists } from './StepFormLists'
import { StepRoleSection } from './StepRoleSection'
import { StepWhatSection } from './StepWhatSection'

type StepFormProps = {
  draft: StepDraft
  onChange: (next: StepDraft) => void
  showProblems: boolean
  problems: readonly string[]
  /** The ID of an existing step cannot change. */
  locked?: boolean
  catalog: Catalog
  catalogStatus: CatalogStatus
  layer?: 'project' | 'user'
  onLayerChange?: (layer: 'project' | 'user') => void
}

/** `planner.steps.problem.id#x` → the key and its detail. */
function hasProblem(problems: readonly string[], name: string): boolean {
  return problems.some((p) => p.split('#')[0] === `planner.steps.problem.${name}`)
}

export function StepForm({
  draft: d,
  onChange,
  showProblems,
  problems,
  locked = false,
  catalog,
  catalogStatus,
  layer,
  onLayerChange
}: StepFormProps): React.JSX.Element {
  const t = useTranslate()
  const set = (patch: Partial<StepDraft>): void => onChange({ ...d, ...patch })
  const step = d.kind === 'task'
  const bad = (name: string): boolean => showProblems && hasProblem(problems, name)
  const suggested = [d.model, d.effort].filter(Boolean).join(' · ')
  const names = catalogStatusNames(catalog, catalogStatus)

  return (
    <form
      noValidate
      onSubmit={(e) => e.preventDefault()}
      className="flex flex-col"
      id="planner-step-form"
    >
      <StepWhatSection
        draft={d}
        set={set}
        bad={bad}
        locked={locked}
        layer={layer}
        onLayerChange={onLayerChange}
      />

      {step ? <StepRoleSection draft={d} set={set} bad={bad} /> : null}

      {suggested ? (
        <Section
          title={t('planner.steps.sectionModel', 'Model')}
          hint={t(
            'planner.steps.modelHint',
            'An older step may still suggest a model. The workflow picks the model of each step now, and wins over this.'
          )}
        >
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs">{suggested}</span>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => set({ model: '', effort: '' })}
            >
              {t('planner.steps.modelRemove', 'Remove')}
            </Button>
          </div>
        </Section>
      ) : null}

      <Section
        title={t('planner.steps.sectionPrompt', 'Prompt')}
        hint={t(
          'planner.steps.promptHint',
          'Fixed instructions the executor reads. Type / for a skill or @ for an agent: every one mentioned is required, unless it is listed as optional below.'
        )}
      >
        <Field
          label={t('planner.steps.prompt', 'Prompt')}
          error={
            bad('prompt')
              ? t('planner.steps.problem.prompt', 'Prompt is required')
              : bad('placeholders')
                ? t(
                    'planner.steps.problem.placeholders',
                    'Prompt is fixed text: no double-brace placeholders'
                  )
                : undefined
          }
        >
          {({ id, describedBy }) => (
            <MentionTextarea
              id={id}
              name="prompt"
              required
              catalog={catalog}
              unavailable={catalogStatus === 'unavailable'}
              value={d.prompt}
              aria-invalid={bad('prompt') || bad('placeholders') || undefined}
              aria-describedby={describedBy}
              onChange={(prompt) => set({ prompt })}
              variant="code"
              className="field-sizing-content max-h-[60vh] min-h-48"
              placeholder={t(
                'planner.steps.promptPlaceholder',
                'Load /sdd-workflow and write the specification for the request in Inputs.'
              )}
            />
          )}
        </Field>
        <RequiredFromPrompt draft={d} names={names} status={catalogStatus} />
      </Section>

      <StepFormLists
        draft={d}
        set={set}
        showDoneProblem={bad('doneWhen')}
        catalog={catalog}
        catalogStatus={catalogStatus}
      />
    </form>
  )
}

function catalogStatusNames(
  catalog: Catalog,
  status: CatalogStatus
): ReturnType<typeof catalogueNames> | null {
  return status === 'ready' ? catalogueNames(catalog) : null
}
