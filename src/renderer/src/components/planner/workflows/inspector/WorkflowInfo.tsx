import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import type { WorkflowShow } from '../../../../../../shared/planner/planner-types'
import { SectionTitle } from '../../ui/SectionTitle'
import type { Draft, interfaceNames } from '../model/model'
import { cn } from '@/lib/class-names'
import { Labeled, Hint, Tags } from './parts'
import { StrParams } from './ParamsEditor'

/** A comma separated list of names, with the ones found in the workflow a click away. */
export function NameList({
  label,
  names,
  suggestions,
  onChange
}: {
  label: string
  names: string[]
  suggestions: string[]
  onChange: (names: string[]) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-1">
      <Labeled label={label}>
        <Input
          variant="code"

          placeholder={t('planner.workflows.inspector.commaSeparated', 'comma separated')}
          defaultValue={names.join(', ')}
          onBlur={(e) => {
            const next = e.target.value
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean)
            if (next.join() !== names.join()) {
              onChange(next)
            }
          }}
        />
      </Labeled>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1">
        {suggestions.map((name) => {
          const on = names.includes(name)
          return (
            <button
              key={name}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? names.filter((n) => n !== name) : [...names, name])}
              className={cn(
                'rounded-sm border px-1.5 py-0.5 font-mono text-2xs',
                on
                  ? 'border-ring bg-accent text-foreground'
                  : 'border-dashed border-input text-muted-foreground hover:bg-accent/50 hover:text-foreground'
              )}
            >
              {on ? '' : '+ '}
              {name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function WorkflowInfo({
  draft,
  show,
  names,
  onDraft
}: {
  draft: Draft
  show?: WorkflowShow
  names: ReturnType<typeof interfaceNames>
  onDraft: (d: Draft) => void
}): React.JSX.Element {
  const t = useTranslate()
  const stats: [string, number][] = show
    ? [
        [t('planner.workflows.inspector.started', 'Plans started'), show.stats.started],
        [t('planner.workflows.inspector.finished', 'Finished'), show.stats.finished],
        [t('planner.workflows.inspector.passed', 'Passed verify'), show.stats.passed],
        [t('planner.workflows.inspector.failed', 'Failed attempts'), show.stats.failed_attempts]
      ]
    : []
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-sm font-semibold">{draft.id}</h2>
        {show ? (
          <p className="text-xs text-muted-foreground">
            {t(
              'planner.workflows.inspector.storeVersions',
              '{{value0}} store · versions {{value1}}',
              {
                value0: show.layer,
                value1: show.versions.join(', ')
              }
            )}
          </p>
        ) : null}
      </div>
      <Labeled label={t('planner.workflows.inspector.description', 'Description')}>
        <Textarea
          rows={3}
          value={draft.description}
          onChange={(e) => onDraft({ ...draft, description: e.target.value })}
        />
      </Labeled>
      {stats.length ? (
        <div className="grid grid-cols-2 gap-2">
          {stats.map(([label, value]) => (
            <div key={label} className="rounded-md bg-muted p-2.5">
              <div className="text-2xs text-muted-foreground">{label}</div>
              <div className="text-lg font-semibold">{value}</div>
            </div>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <SectionTitle>
          {t('planner.workflows.inspector.interface', 'Interface (as a sub-workflow)')}
        </SectionTitle>
        {(['inputs', 'outputs'] as const).map((key) => (
          <NameList
            key={`${key}:${draft.id}:${draft[key]?.join()}`}
            label={
              key === 'inputs'
                ? t('planner.workflows.inspector.inputsNeeded', 'Inputs it needs')
                : t('planner.workflows.inspector.outputsPublished', 'Outputs it publishes')
            }
            names={draft[key] ?? []}
            suggestions={names[key]}
            onChange={(next) => onDraft({ ...draft, [key]: next })}
          />
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <SectionTitle>{t('planner.workflows.inspector.parameters', 'Parameters')}</SectionTitle>
        {Object.keys(draft.params).length === 0 ? <Tags items={[]} /> : null}
        {Object.entries(draft.params)
          .filter(([, p]) => p.type !== 'str')
          .map(([name, p]) => (
            <div key={name} className="rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs">
              {name}: {p.type}
              {p.default != null ? ` = ${p.default}` : ''}
            </div>
          ))}
        <StrParams params={draft.params} onChange={(params) => onDraft({ ...draft, params })} />
      </div>
      {show && show.pinned_by.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <SectionTitle>{t('planner.workflows.inspector.pinnedBy', 'Pinned by')}</SectionTitle>
          <Tags items={show.pinned_by} />
          <Hint>
            {t(
              'planner.workflows.inspector.pinnedHint',
              'Pinned versions never change: saving writes the next version.'
            )}
          </Hint>
        </div>
      ) : null}
      <Hint>
        {t(
          'planner.workflows.inspector.help',
          "Select a node to edit it. Drag from a node's handle to another node to connect them."
        )}
      </Hint>
    </div>
  )
}
