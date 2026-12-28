import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { Catalog, CatalogItem } from '#shared/planner/planner-types'
import { TOOL_KINDS, type StepDraft } from '../domain/step-model'
import { CatalogNamePicker, MentionTextarea, type CatalogStatus } from '../mentions'
import { AddButton, ChoiceSelect, Field, RemoveButton, Section } from './step-form-fields'
import { TagInput } from './TagInput'

export function StepToolsSection({
  draft: d,
  set,
  catalog,
  catalogStatus
}: {
  draft: StepDraft
  set: (patch: Partial<StepDraft>) => void
  catalog: Catalog
  catalogStatus: CatalogStatus
}): React.JSX.Element {
  const t = useTranslate()
  const unavailable = catalogStatus === 'unavailable'
  const listed = (kind: string): CatalogItem[] =>
    kind === 'agent' ? catalog.agents : kind === 'skill' ? catalog.skills : []
  return (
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
  )
}
