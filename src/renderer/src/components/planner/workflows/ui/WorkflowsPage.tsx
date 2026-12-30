import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
import type { StepDefinitionEntry, WorkflowShow } from '#shared/planner/planner-types'
import { useCli } from '../../lib/use-cli'
import { PlannerPanelEmpty } from '../../ui/PlannerPanelEmpty'
import type { Fresh } from '../model/editor-init'
import { WorkflowEditor, type WorkflowEditorProps } from './WorkflowEditor'

type Listing = { workflows: WorkflowShow[] }

export function WorkflowsPage({
  renderStepEditor
}: Pick<WorkflowEditorProps, 'renderStepEditor'>): React.JSX.Element {
  const t = useTranslate()
  const list = useCli<Listing>(['workflow', 'list'])
  const steps = useCli<{ steps: StepDefinitionEntry[] }>(['step-definition', 'list'])
  // Set when a task sent the reader here to see its workflow.
  const [asked] = useState(() => useAppStore.getState().plannerLocation.workflow?.split('@'))
  const [picked, setPicked] = useState<string | null>(asked?.[0] ?? null)
  const [version, setVersion] = useState<number | null>(asked?.[1] ? Number(asked[1]) : null)
  const [fresh, setFresh] = useState<Fresh | null>(null)
  const [naming, setNaming] = useState(false)
  const allWorkflows = list.data?.workflows ?? []
  const ids = allWorkflows.map((w) => w.workflow.id)
  const current = fresh?.id ?? picked ?? ids[0] ?? null
  const show = useCli<WorkflowShow>(
    current && !fresh
      ? ['workflow', 'show', version !== null ? `${current}@${version}` : current]
      : null
  )

  if (list.error && !list.data) {
    return (
      <div
        role="alert"
        className="flex flex-col items-start gap-2 px-(--rail-page-gutter) py-4 text-xs"
      >
        <p>{list.error.message}</p>
        <Button type="button" variant="outline" size="toolbar" onClick={() => void list.refetch()}>
          {t('planner.retry', 'Retry')}
        </Button>
      </div>
    )
  }
  if (list.data && !ids.length && !fresh && !naming) {
    return (
      <div className="flex flex-1 flex-col">
        <PlannerPanelEmpty
          title={t('planner.workflows.emptyTitle', 'No workflows yet')}
          body={t('planner.workflows.emptyBody', 'Reusable workflows appear here.')}
        />
        <div className="flex justify-center pb-6">
          <Button size="toolbar" onClick={() => setNaming(true)}>
            {t('planner.workflows.newWorkflow', '+ New workflow…')}
          </Button>
        </div>
      </div>
    )
  }

  // A new load (another workflow, version, saved copy or node set after a group) starts a fresh editor.
  const loaded = show.data?.workflow
  const editorKey = fresh
    ? `new:${fresh.id}`
    : loaded
      ? `${loaded.id}@${loaded.version}:${show.data?.incomplete_steps?.length ?? 0}:${Object.keys(loaded.nodes).join(',')}`
      : `loading:${current}`
  return (
    <WorkflowEditor
      key={editorKey}
      shown={fresh ? undefined : show.data}
      loadError={show.error?.message}
      fresh={fresh}
      current={current}
      naming={naming}
      ids={ids}
      allWorkflows={allWorkflows}
      allSteps={steps.data?.steps ?? []}
      refetchList={list.refetch}
      refetchShow={show.refetch}
      refetchSteps={steps.refetch}
      renderStepEditor={renderStepEditor}
      onCancelNaming={() => setNaming(false)}
      onCreate={(id, scope) => {
        setNaming(false)
        setFresh({ id, scope })
      }}
      onSwitch={(id, at) => {
        setFresh(null)
        setVersion(at ?? null)
        if (id === '+new') {
          setNaming(true)
          return
        }
        setPicked(id)
      }}
      onPickVersion={setVersion}
      onSaved={(id) => {
        setFresh(null)
        setPicked(id)
        setVersion(null)
      }}
      onDeleted={() => {
        setPicked(null)
        setVersion(null)
      }}
    />
  )
}
