import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDraft } from '../domain/step-model'
import { AddButton, RemoveButton, Section } from './step-form-fields'
import { StepDataSection } from './StepDataSection'
import { StepParamsSection } from './StepParamsSection'
import { StepToolsSection } from './StepToolsSection'
import type { CatalogStatus } from '../mentions'
import type { Catalog } from '#shared/planner/planner-types'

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
  return (
    <>
      <StepToolsSection draft={d} set={set} catalog={catalog} catalogStatus={catalogStatus} />
      <StepDataSection draft={d} set={set} />
      <StepParamsSection draft={d} set={set} />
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
