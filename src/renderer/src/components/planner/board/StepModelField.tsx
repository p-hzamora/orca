import { useTranslate } from '@/i18n/use-translate'
import type { Step, Worker } from '#shared/planner/planner-types'
import { WorkerField } from '../agents'
import { useOrcaModels } from '../lib/use-orca-models'
import { SectionTitle } from '../ui/SectionTitle'
import { workerLabel } from './board'

/** The model of one step in this plan only; the workflow keeps its own. */
export function StepModelField({
  step,
  project,
  disabled,
  onPick
}: {
  step: Step
  project: string | undefined
  disabled: boolean
  onPick: (worker: Worker | null) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const models = useOrcaModels(project)
  const usual = workerLabel(step.spec.worker)
  return (
    <section className="flex flex-col gap-1.5" inert={disabled}>
      <SectionTitle>{t('planner.drawer.model', 'Model in this plan')}</SectionTitle>
      <WorkerField
        emptyLabel={
          usual
            ? t('planner.drawer.modelWorkflow', "The workflow's ({{value0}})", { value0: usual })
            : t('planner.drawer.modelPlan', "The plan's default")
        }
        value={step.worker}
        models={models}
        onChange={(next) => void onPick(next)}
      />
      <p className="text-xs text-muted-foreground">
        {t('planner.drawer.modelHint', 'You can change it until the step starts.')}
      </p>
    </section>
  )
}
