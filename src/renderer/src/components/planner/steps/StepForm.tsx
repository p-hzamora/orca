import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import type { Catalog } from '../../../../../shared/planner/planner-types'
import { EffortSelect, ModelSelect, WorkerSelect } from '../agents'
import { agentOfModel } from '../planner/agent-models'
import { MentionTextarea, type CatalogStatus } from '../mentions'
import { catalogueNames, KIND_VALUES, PROFILE_VALUES, STEP_ID, type StepDraft } from './model'
import { ChoiceSelect, Field, Section } from './step-form-fields'
import { RequiredFromPrompt } from './RequiredFromPrompt'
import { StepFormLists } from './StepFormLists'

type StepFormProps = {
  draft: StepDraft
  onChange: (next: StepDraft) => void
  showProblems: boolean
  problems: readonly string[]
  /** The ID of an existing step cannot change. */
  locked?: boolean
  models: OrcaModels | undefined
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
  models,
  catalog,
  catalogStatus,
  layer,
  onLayerChange
}: StepFormProps): React.JSX.Element {
  const t = useTranslate()
  const [pickedWorker, setPickedWorker] = useState<string | null>(null)
  const set = (patch: Partial<StepDraft>): void => onChange({ ...d, ...patch })
  const task = d.kind === 'task'
  const bad = (name: string): boolean => showProblems && hasProblem(problems, name)
  const worker = pickedWorker ?? agentOfModel(models, d.model) ?? ''
  const names = catalogStatusNames(catalog, catalogStatus)

  return (
    <form
      noValidate
      onSubmit={(e) => e.preventDefault()}
      className="flex flex-col"
      id="planner-step-form"
    >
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
                  { value: 'task', label: t('planner.steps.kindTask', 'Task') },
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
          {task ? (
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
            'One line: what the step achieves. It becomes the task’s objective.'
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

      {task ? (
        <Section
          title={t('planner.steps.sectionRole', 'Role and variant')}
          hint={t(
            'planner.steps.roleHint',
            'Steps that share a role are interchangeable: a workflow asks for the role and the plan picks the variant. Give both or neither; variants need the same inputs and outputs.'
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
      ) : null}

      <Section
        title={t('planner.steps.sectionWorker', 'Worker')}
        hint={t(
          'planner.steps.workerHint',
          'A suggestion for who runs the step; a workflow node or `orca dispatch` may override it.'
        )}
      >
        <div className="grid gap-3 @lg/rail-page:grid-cols-3">
          <Field label={t('planner.steps.workerAgent', 'Worker agent')}>
            {({ id }) => (
              <WorkerSelect
                id={id}
                models={models}
                value={worker || null}
                onChange={(next) => {
                  setPickedWorker(next)
                  set({ model: '', effort: '' })
                }}
              />
            )}
          </Field>
          <Field label={t('planner.steps.workerModel', 'Worker model')}>
            {({ id }) => (
              <ModelSelect
                id={id}
                models={models}
                worker={worker}
                value={d.model || null}
                onChange={(model) => set({ model: model ?? '', effort: '' })}
              />
            )}
          </Field>
          <Field label={t('planner.steps.workerEffort', 'Worker effort')}>
            {({ id }) => (
              <EffortSelect
                id={id}
                models={models}
                worker={worker}
                model={d.model}
                value={d.effort || null}
                onChange={(effort) => set({ effort: effort ?? '' })}
              />
            )}
          </Field>
        </div>
      </Section>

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

      <StepFormLists draft={d} set={set} showDoneProblem={bad('doneWhen')} />
    </form>
  )
}

function catalogStatusNames(
  catalog: Catalog,
  status: CatalogStatus
): ReturnType<typeof catalogueNames> | null {
  return status === 'ready' ? catalogueNames(catalog) : null
}
