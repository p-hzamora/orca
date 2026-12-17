import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { TOOL_KINDS, type StepDraft } from '../domain/step-model'
import { AddButton, ChoiceSelect, Field, RemoveButton, Section } from './step-form-fields'
import { TagInput } from './TagInput'
import { CatalogNamePicker, MentionTextarea, type CatalogStatus } from '../mentions'
import type { Catalog, CatalogItem } from '../../../../../shared/planner/planner-types'

type StepFormListsProps = {
  draft: StepDraft
  set: (patch: Partial<StepDraft>) => void
  showDoneProblem: boolean
  catalog: Catalog
  catalogStatus: CatalogStatus
}

/** The list-shaped sections of the form: tools, data, parameters and checks. */
export function StepFormLists({
  draft: d,
  set,
  showDoneProblem,
  catalog,
  catalogStatus
}: StepFormListsProps): React.JSX.Element {
  const t = useTranslate()
  const step = d.kind === 'task'
  const unavailable = catalogStatus === 'unavailable'
  const listed = (kind: string): CatalogItem[] =>
    kind === 'agent' ? catalog.agents : kind === 'skill' ? catalog.skills : []
  return (
    <>
      <Section
        title={t('planner.steps.sectionTools', 'Tools and optional')}
        hint={t(
          'planner.steps.toolsHint',
          'Required tools must be there; optional skills, agents and tools are used where the executor has them, with a fallback otherwise.'
        )}
      >
        <Field
          label={t('planner.steps.requiredTools', 'Required tools')}
          hint={t('planner.steps.requiredToolsHint', 'Commands or MCP tools: gh, uv…')}
          className="@lg/rail-page:w-1/2"
        >
          {({ id }) => (
            <TagInput
              id={id}
              label={t('planner.steps.requiredTools', 'Required tools')}
              values={d.tools}
              onChange={(tools) => set({ tools })}
              placeholder={t('planner.steps.example.gh', 'gh')}
            />
          )}
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium">{t('planner.steps.optional', 'Optional')}</span>
          {d.optional.map((tool, i) => {
            const patch = (p: Partial<typeof tool>): void =>
              set({ optional: d.optional.map((x, j) => (j === i ? { ...x, ...p } : x)) })
            return (
              // oxlint-disable-next-line react-doctor/no-array-index-as-key -- SAFETY: rows only append or remove and every field is controlled, so no state is tied to a row
              <div key={i} className="flex flex-col gap-2 rounded-md border border-border p-3">
                <div className="flex items-center gap-2">
                  <ChoiceSelect
                    aria-label={t('planner.steps.optionalKind', 'Optional {{value0}} kind', {
                      value0: i + 1
                    })}
                    value={tool.kind}
                    className="w-28"
                    choices={TOOL_KINDS.map((k) => ({ value: k, label: k }))}
                    onChange={(value) => {
                      const kind = TOOL_KINDS.find((k) => k === value) ?? tool.kind
                      // A skill's name is no agent's: keep it only where the new kind lists it.
                      const keep = kind === 'tool' || listed(kind).some((x) => x.name === tool.name)
                      patch({ kind, ...(keep ? {} : { name: '' }) })
                    }}
                  />
                  {tool.kind === 'tool' ? (
                    <Input
                      aria-label={t('planner.steps.optionalName', 'Optional {{value0}} name', {
                        value0: i + 1
                      })}
                      value={tool.name}
                      variant="code"
                      placeholder={t('planner.steps.example.noesis', 'noesis')}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  ) : (
                    <CatalogNamePicker
                      kind={tool.kind === 'agent' ? 'agent' : 'skill'}
                      items={listed(tool.kind)}
                      value={tool.name}
                      unavailable={unavailable}
                      aria-label={t('planner.steps.optionalName', 'Optional {{value0}} name', {
                        value0: i + 1
                      })}
                      onChange={(name) => patch({ name })}
                    />
                  )}
                  <RemoveButton
                    label={t('planner.steps.removeOptional', 'Remove optional {{value0}}', {
                      value0: i + 1
                    })}
                    onClick={() => set({ optional: d.optional.filter((_, j) => j !== i) })}
                  />
                </div>
                <Field label={t('planner.steps.useIt', 'Use it to')}>
                  {({ id }) => (
                    <MentionTextarea
                      id={id}
                      value={tool.use}
                      catalog={catalog}
                      unavailable={unavailable}
                      className="min-h-12"
                      onChange={(use) => patch({ use })}
                    />
                  )}
                </Field>
                <Field
                  label={t('planner.steps.otherwise', 'Otherwise')}
                  hint={t(
                    'planner.steps.otherwiseHint',
                    'What to do without it. Leave empty to just skip it.'
                  )}
                >
                  {({ id, describedBy }) => (
                    <MentionTextarea
                      id={id}
                      aria-describedby={describedBy}
                      value={tool.otherwise}
                      catalog={catalog}
                      unavailable={unavailable}
                      className="min-h-12"
                      onChange={(otherwise) => patch({ otherwise })}
                    />
                  )}
                </Field>
              </div>
            )
          })}
          <AddButton
            onClick={() =>
              set({
                optional: [...d.optional, { kind: 'skill', name: '', use: '', otherwise: '' }]
              })
            }
          >
            {t('planner.steps.addOptional', 'Add an optional skill, agent or tool')}
          </AddButton>
        </div>
      </Section>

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
                placeholder={t(
                  'planner.steps.paramDefaultPlaceholder',
                  'default (empty: required)'
                )}
                onChange={(e) => patch({ default: e.target.value })}
              />
              <Input
                aria-label={t(
                  'planner.steps.paramDescription',
                  'Parameter {{value0}} description',
                  { value0: i + 1 }
                )}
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

      <Section
        title={t('planner.steps.sectionDone', 'Done when')}
        hint={t(
          'planner.steps.doneHint',
          'Observable checks; the executor reports evidence for each by number.'
        )}
      >
        {d.doneWhen.map((check, i) => (
          // oxlint-disable-next-line react-doctor/no-array-index-as-key -- SAFETY: rows only append or remove and every field is controlled, so no state is tied to a row
          <div key={i} className="flex items-center gap-2">
            <span className="w-5 text-right font-mono text-xs text-muted-foreground">{i + 1}.</span>
            <Input
              aria-label={t('planner.steps.check', 'Check {{value0}}', { value0: i + 1 })}
              value={check}
              placeholder={t(
                'planner.steps.checkPlaceholder',
                'every acceptance criterion maps to a verification'
              )}
              onChange={(e) =>
                set({ doneWhen: d.doneWhen.map((x, j) => (j === i ? e.target.value : x)) })
              }
            />
            <RemoveButton
              label={t('planner.steps.removeCheck', 'Remove check {{value0}}', { value0: i + 1 })}
              onClick={() => set({ doneWhen: d.doneWhen.filter((_, j) => j !== i) })}
            />
          </div>
        ))}
        {showDoneProblem ? (
          <p className="text-2xs text-destructive">
            {t('planner.steps.problem.doneWhen', 'A step needs at least one “done when” check')}
          </p>
        ) : null}
        <AddButton onClick={() => set({ doneWhen: [...d.doneWhen, ''] })}>
          {t('planner.steps.addCheck', 'Add a check')}
        </AddButton>
      </Section>
    </>
  )
}
