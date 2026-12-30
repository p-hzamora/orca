import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { guardPlannerLeave } from '../lib/unsaved-changes'
import { useCli } from '../lib/use-cli'
import { CliErrorBlock } from './CliErrorBlock'
import { StepEditor } from './StepEditor'
import { useStepDraft } from './use-step-draft'

export type WorkflowStepSheetProps = {
  /** The version the workflow uses, `ID@V`. */
  stepRef: string
  workflowId: string
  takenIds: ReadonlySet<string>
  onSaved: (saved: StepDefinitionEntry) => void
  onShared: () => void
  onClose: () => void
}

/** The step editor over a workflow: it edits the version the workflow uses. */
export function WorkflowStepSheet(props: WorkflowStepSheetProps): React.JSX.Element {
  const step = useCli<StepDefinitionEntry>(['step-definition', 'show', props.stepRef])
  return step.data ? (
    <LoadedStep
      {...props}
      entry={step.data}
      onShared={() => {
        void step.refetch()
        props.onShared()
      }}
    />
  ) : (
    <StepSheet stepRef={props.stepRef} onClose={props.onClose}>
      {step.error ? (
        <CliErrorBlock error={step.error} onRetry={() => void step.refetch()} />
      ) : (
        <div aria-busy className="m-4 h-10 animate-pulse rounded-md bg-muted/60" />
      )}
    </StepSheet>
  )
}

function LoadedStep({
  entry,
  stepRef,
  workflowId,
  takenIds,
  onSaved,
  onShared,
  onClose
}: WorkflowStepSheetProps & { entry: StepDefinitionEntry }): React.JSX.Element {
  const state = useStepDraft(entry)
  // The workflow under the sheet may be unsaved too; closing only loses the step's own edits.
  const close = (): void => (state.dirty ? guardPlannerLeave(onClose) : onClose())
  return (
    <StepSheet stepRef={stepRef} onClose={close}>
      <StepEditor
        entry={entry}
        state={state}
        creating={false}
        scope="all"
        within={workflowId}
        takenIds={takenIds}
        onSaved={onSaved}
        onShared={onShared}
        onCancel={close}
      />
    </StepSheet>
  )
}

function StepSheet({
  stepRef,
  onClose,
  children
}: {
  stepRef: string
  onClose: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Sheet open onOpenChange={(next) => (next ? undefined : onClose())}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="@container/rail-page w-full [--rail-page-gutter:16px] sm:max-w-[720px]"
      >
        <SheetTitle className="sr-only">
          {t('planner.steps.sheetTitle', 'Edit step {{value0}}', { value0: stepRef })}
        </SheetTitle>
        <SheetDescription className="sr-only">
          {t('planner.steps.sheetBody', 'Changes the step this workflow uses.')}
        </SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  )
}
