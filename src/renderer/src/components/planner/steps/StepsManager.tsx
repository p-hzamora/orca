import { PencilLine } from 'lucide-react'
import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { useCli } from '../lib/use-cli'
import { guardPlannerLeave } from '../lib/unsaved-changes'
import { SidePanel } from '../ui/SidePanel'
import { DeleteStepDialog } from './DeleteStepDialog'
import { loadScope, saveScope, stepKey, type Scope } from '../domain/scope'
import { PruneDialog } from './PruneDialog'
import { StepEditor } from './StepEditor'
import { useStepDraft } from './use-step-draft'
import { StepList } from './StepList'

export type { Scope } from '../domain/scope'

const NEW_KEY = 'new'

export function StepsManager(): React.JSX.Element {
  const t = useTranslate()
  const steps = useCli<{ steps: StepDefinitionEntry[] }>(['step-definition', 'list'])
  const [scope, setScope] = useState<Scope>(loadScope)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StepDefinitionEntry | null>(null)
  const [pruneOpen, setPruneOpen] = useState(false)
  // A save keeps the version, so it is what opens the saved text in a fresh editor.
  const [saves, setSaves] = useState(0)

  const entries = steps.data?.steps ?? []
  const creating = selectedKey === NEW_KEY
  const selected = creating ? null : (entries.find((e) => stepKey(e) === selectedKey) ?? null)

  const chooseScope = (next: Scope): void => {
    setScope(next)
    saveScope(next)
  }

  const saved = async (entry: StepDefinitionEntry): Promise<void> => {
    await steps.refetch()
    setSelectedKey(stepKey(entry))
    setSaves((n) => n + 1)
  }

  return (
    <div className="@container/steps flex min-h-0 flex-1 flex-col @3xl/rail-page:flex-row">
      <SidePanel
        side="left"
        storageKey="steps"
        label={t('planner.steps.list', 'Step list')}
        defaultWidth={320}
      >
        <StepList
          entries={entries}
          loading={steps.loading}
          error={steps.error}
          selectedKey={selectedKey}
          scope={scope}
          onScopeChange={chooseScope}
          onSelect={(entry) => guardPlannerLeave(() => setSelectedKey(stepKey(entry)))}
          onNew={() => guardPlannerLeave(() => setSelectedKey(NEW_KEY))}
          onRetry={() => void steps.refetch()}
          onDelete={setDeleteTarget}
          onPrune={() => setPruneOpen(true)}
        />
      </SidePanel>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        {creating || selected ? (
          <OpenStep
            key={creating ? NEW_KEY : `${stepKey(selected!)}@${selected!.step.version}:${saves}`}
            entry={selected}
            creating={creating}
            scope={scope}
            takenIds={new Set(entries.map((e) => e.step.id))}
            onSaved={(entry) => void saved(entry)}
            onShared={() => void steps.refetch()}
            onCancel={() => guardPlannerLeave(() => setSelectedKey(null))}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-(--rail-page-gutter) py-10 text-center text-xs text-muted-foreground">
            <PencilLine aria-hidden className="size-5" />
            <p>{t('planner.steps.pick', 'Pick a step to edit it, or create a new one.')}</p>
          </div>
        )}
      </section>
      <DeleteStepDialog
        entry={deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        onDone={(id) => {
          setDeleteTarget(null)
          if (selected?.step.id === id) {
            setSelectedKey(null)
          }
          void steps.refetch()
        }}
      />
      <PruneDialog
        open={pruneOpen}
        scope={scope}
        onOpenChange={setPruneOpen}
        onDone={() => void steps.refetch()}
      />
    </div>
  )
}

function OpenStep(
  props: Omit<React.ComponentProps<typeof StepEditor>, 'state'>
): React.JSX.Element {
  return <StepEditor {...props} state={useStepDraft(props.entry)} />
}
