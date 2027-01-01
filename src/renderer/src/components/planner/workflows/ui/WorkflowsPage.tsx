import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { StepDefinitionEntry, WorkflowShow } from '#shared/planner/planner-types'
import { confirmDiscardPlannerChanges } from '../../lib/unsaved-changes'
import { useCli } from '../../lib/use-cli'
import type { Fresh } from '../model/editor-init'
import { WorkflowEditor, type WorkflowEditorProps } from './WorkflowEditor'
import { WorkflowTable } from './WorkflowTable'

type Listing = { workflows: WorkflowShow[] }

/** The list while `ref` is undefined, a saved workflow (`ID` or `ID@VERSION`), or one being drawn. */
type Screen = { kind: 'saved'; ref: string | undefined } | { kind: 'new'; draft: Fresh }

/** What the tab shows. A saved workflow is kept in the page's location, so Back leads to the list. */
function useWorkflowScreen(): {
  screen: Screen
  open: (ref: string | undefined) => void
  draw: (draft: Fresh) => void
} {
  const { tab, workflow } = useAppStoreKey('plannerLocation')
  const [screen, setScreen] = useState<Screen>({ kind: 'saved', ref: workflow })
  // The location this tab last asked for or accepted; any other one came from Back or Forward.
  const settled = useRef(workflow)
  useEffect(() => {
    const before = settled.current
    // The page itself asks about a move to another tab.
    if (tab !== 'workflows' || workflow === before) {
      return
    }
    settled.current = workflow
    void confirmDiscardPlannerChanges().then((leave) => {
      if (leave) {
        setScreen({ kind: 'saved', ref: workflow })
      } else {
        settled.current = before
        appStoreActions.visitPlanner({ workflow: before })
      }
    })
  }, [tab, workflow])

  const open = (ref: string | undefined): void => {
    settled.current = ref
    setScreen({ kind: 'saved', ref })
    appStoreActions.visitPlanner({ workflow: ref })
  }
  return { screen, open, draw: (draft) => setScreen({ kind: 'new', draft }) }
}

/** The list of workflows, or the editor of the one opened from it. */
export function WorkflowsPage({
  renderStepEditor
}: Pick<WorkflowEditorProps, 'renderStepEditor'>): React.JSX.Element {
  const t = useTranslate()
  const list = useCli<Listing>(['workflow', 'list'])
  const steps = useCli<{ steps: StepDefinitionEntry[] }>(['step-definition', 'list'])
  const { screen, open, draw } = useWorkflowScreen()
  const [naming, setNaming] = useState(false)
  const allWorkflows = list.data?.workflows ?? []
  const fresh = screen.kind === 'new' ? screen.draft : null
  const opened = screen.kind === 'saved' ? screen.ref : undefined
  const show = useCli<WorkflowShow>(opened ? ['workflow', 'show', opened] : null)
  const create = (id: string, scope: Fresh['scope']): void => {
    setNaming(false)
    draw({ id, scope })
  }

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
  const current = fresh?.id ?? opened?.split('@')[0] ?? null
  if (current === null) {
    return (
      <WorkflowTable
        workflows={allWorkflows}
        loading={list.loading && !list.data}
        naming={naming}
        onNaming={setNaming}
        onCreate={create}
        onOpen={open}
        refetch={list.refetch}
      />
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
      ids={allWorkflows.map((w) => w.workflow.id)}
      allWorkflows={allWorkflows}
      allSteps={steps.data?.steps ?? []}
      refetchList={list.refetch}
      refetchShow={show.refetch}
      refetchSteps={steps.refetch}
      renderStepEditor={renderStepEditor}
      onCancelNaming={() => setNaming(false)}
      onCreate={create}
      onSwitch={(id, at) => {
        if (id === '+new') {
          setNaming(true)
        } else {
          open(at === undefined ? id : `${id}@${at}`)
        }
      }}
      onPickVersion={(at) => open(`${current}@${at}`)}
      onSaved={open}
      onDeleted={() => open(undefined)}
      onBack={() => {
        setNaming(false)
        open(undefined)
      }}
    />
  )
}
