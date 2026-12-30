import { ReactFlowProvider } from '@xyflow/react'
import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { StepDefinitionEntry, WorkflowShow } from '#shared/planner/planner-types'
import { ProblemsPanel } from './ProblemsPanel'
import { WorkflowsToolbar } from './WorkflowsToolbar'
import { DeleteWorkflowDialog } from './DeleteWorkflowDialog'
import { SharedWorkflowDialog } from './SharedWorkflowDialog'
import { workflowsNesting } from '../../domain/step-users'
import { DraftYaml, EditorPlaceholder } from './editor-stand-ins'
import { FlowCanvas } from './FlowCanvas'
import { EditorInspector } from './EditorInspector'
import { removeElements } from '../model/model'
import { Palette } from './Palette'
import { initialDoc, type Fresh } from '../model/editor-init'
import { ExtraDialogs } from '../wiring/ExtraDialogs'
import { ToolbarExtras } from '../wiring/ToolbarExtras'
import { useEditorExtras } from '../wiring/use-editor-extras'
import { useCanvasLayout } from '../model/use-canvas-layout'
import { useCanvasView } from '../model/use-canvas-view'
import { useDraftEdits } from '../model/use-draft-edits'
import { useEditorDoc } from '../model/use-editor-doc'
import { useElementSize } from '../model/use-element-size'
import { useGuardedSwitch } from '../model/use-guarded-switch'
import { useNodeStepEdit } from '../model/use-node-step-edit'
import { useUndoShortcuts } from '../model/use-undo-shortcuts'
import { useWorkflowIo } from '../model/use-workflow-io'
import type { Scope } from '../model/workflow-actions'
import '../../ui/flow-canvas.css'

export type WorkflowEditorProps = {
  /** The loaded workflow; the page keys this editor by it, so a new load starts a new editor. */
  shown: WorkflowShow | undefined
  loadError: string | undefined
  fresh: Fresh | null
  current: string | null
  naming: boolean
  ids: string[]
  allWorkflows: WorkflowShow[]
  allSteps: StepDefinitionEntry[]
  refetchList: () => Promise<void>
  refetchShow: () => Promise<void>
  refetchSteps: () => Promise<void>
  onCancelNaming: () => void
  onCreate: (id: string, scope: Scope) => void
  onSwitch: (id: string, version?: number) => void
  onPickVersion: (v: number) => void
  onSaved: (id: string) => void
  onDeleted: () => void
  /** The step editor, given by the panel: this feature does not import the steps one. */
  renderStepEditor: (step: StepEditorSlot) => React.ReactNode
}

export type StepEditorSlot = {
  stepRef: string
  workflowId: string
  takenIds: ReadonlySet<string>
  onSaved: (saved: StepDefinitionEntry) => void
  onShared: () => void
  onClose: () => void
}

export function WorkflowEditor(p: WorkflowEditorProps): React.JSX.Element {
  const t = useTranslate()
  const { shown, fresh, allSteps, allWorkflows } = p
  const gaps = useMemo(() => (fresh ? [] : (shown?.incomplete_steps ?? [])), [fresh, shown])

  const [canvasBox, canvasSize] = useElementSize<HTMLDivElement>()
  const view = useCanvasView(canvasSize)
  const { direction, terminalText, target, page } = view
  const [init] = useState(() =>
    initialDoc(shown, fresh, gaps, { direction, page, text: terminalText })
  )
  const doc = useEditorDoc(init, !!fresh)
  const { draft, positions, setPositions, routes, setRoutes, foldLen, setFoldLen } = doc
  const { expanded, issues, setIssues, dirty, setDirty, history } = doc
  const [selected, setSelected] = useState<string | null>(null)
  const [yaml, setYaml] = useState(false)
  const [fit, setFit] = useState<number | null>(null)
  const [pageOpen, setPageOpen] = useState(false)
  const [hiddenFor, setHiddenFor] = useState<string | null>(null)

  const { remember, undo, redo } = history
  const layout = useCanvasLayout({
    ...doc,
    ...view,
    remember,
    unmeasuredId: init.draft?.id ?? null
  })

  const x = useEditorExtras({
    draft,
    fresh: !!fresh,
    props: p,
    view: { positions, routes, foldLen },
    set: { positions: setPositions, routes: setRoutes, foldLen: setFoldLen },
    keepSaved: layout.keepSaved,
    setDirty,
    openDraft: (id) => switchTo(id)
  })

  const issuesKey = JSON.stringify(issues ?? [])
  const problemsHidden = hiddenFor === issuesKey
  const nesting = fresh ? [] : workflowsNesting(shown?.pinned_by ?? [])
  const io = useWorkflowIo({
    draft,
    dirty,
    setDirty,
    setIssues,
    onUnhide: () => setHiddenFor(null),
    gaps,
    knownIds: p.ids,
    freshScope: fresh ? fresh.scope : null,
    layer: shown?.layer,
    version: fresh ? undefined : shown?.workflow.version,
    nesting,
    refetchList: p.refetchList,
    refetchShow: p.refetchShow,
    refetchSteps: p.refetchSteps,
    onSaved: p.onSaved,
    onDeleted: p.onDeleted
  })

  useUndoShortcuts(undo, redo, yaml)

  const { route, beforeRoute, turn, changeText, changeTarget, edit, addStep } = useDraftEdits({
    doc,
    view,
    setSelected,
    layout,
    allSteps,
    allWorkflows
  })

  const stepEdit = useNodeStepEdit({
    draft,
    dirty,
    fresh: !!fresh,
    edit,
    saveRepinned: io.saveRepinned,
    recheck: () => void io.validate({ live: true }),
    refetch: () => Promise.all([p.refetchList(), p.refetchShow(), p.refetchSteps()])
  })

  const { switchTo, pickVersion } = useGuardedSwitch(doc, setSelected, p)

  const flagged = new Set((issues ?? []).map((i) => i.node).filter((n): n is string => !!n))
  const loaded = shown?.workflow

  return (
    <section
      aria-label={t('planner.workflows.title', 'Workflows')}
      className="flex min-h-0 flex-1 flex-col"
    >
      <WorkflowsToolbar
        naming={p.naming}
        ids={p.ids}
        allWorkflows={allWorkflows}
        fresh={fresh}
        current={p.current}
        loaded={loaded}
        versions={shown?.versions ?? []}
        shownVersion={loaded?.version}
        dirty={dirty}
        issues={issues}
        checking={io.checking}
        problemsHidden={problemsHidden}
        hasDraft={!!draft}
        yaml={yaml}
        direction={direction}
        terminalText={terminalText}
        target={target}
        fit={fit}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onCancelNaming={p.onCancelNaming}
        onCreate={(id, scope) => {
          setSelected(null)
          p.onCreate(id, scope)
        }}
        onSwitch={switchTo}
        onPickVersion={pickVersion}
        onToggleProblems={() => setHiddenFor(problemsHidden ? null : issuesKey)}
        onDelete={() => p.current && io.setDeleting({ id: p.current, busy: false })}
        onUndo={undo}
        onRedo={redo}
        onTurn={turn}
        onText={changeText}
        onTarget={changeTarget}
        pageOpen={pageOpen}
        onPageOpen={setPageOpen}
        onYaml={() => setYaml(!yaml)}
        onValidate={() => void io.validate()}
        onSave={() => void io.save()}
        onSaveVersion={() => void io.save({ newVersion: true })}
        extras={<ToolbarExtras x={x} hasDraft={!!draft} page={target === 'screen' ? null : page} />}
      />
      <div className="flex min-h-0 flex-1 flex-col @3xl/rail-page:flex-row">
        <Palette
          steps={allSteps}
          workflows={allWorkflows.filter((w) => w.workflow.id !== draft?.id)}
          onAdd={(ref) => addStep(ref)}
          draft={draft}
          selected={selected}
          onSelect={setSelected}
          onEditStep={stepEdit.open}
        />
        <div ref={canvasBox} className="relative min-h-80 min-w-0 flex-1">
          {issues && issues.length > 0 && !problemsHidden ? (
            <ProblemsPanel
              issues={issues}
              onSelect={setSelected}
              onHide={() => setHiddenFor(issuesKey)}
            />
          ) : null}
          {!draft || !x.layoutReady ? (
            <EditorPlaceholder loadError={p.loadError} />
          ) : yaml ? (
            <DraftYaml draft={draft} />
          ) : (
            <ReactFlowProvider>
              <FlowCanvas
                draft={draft}
                steps={allSteps}
                direction={direction}
                positions={positions}
                selected={selected}
                flagged={flagged}
                onDraft={edit}
                onPositions={setPositions}
                onSelect={setSelected}
                onRemove={(nodes, edges) => {
                  edit(removeElements(draft, nodes, edges))
                  setSelected(null)
                }}
                onBeforeMove={() => remember(false)}
                onDropStep={addStep}
                onSizes={layout.measured}
                routes={routes}
                onRoute={route}
                onBeforeRoute={beforeRoute}
                groups={layout.groups}
                onToggle={layout.toggleGroup}
                page={target === 'screen' ? null : page}
                terminalText={terminalText}
                onFit={setFit}
                onPress={() => setPageOpen(false)}
                extras={{
                  setScene: x.share.setScene,
                  onPicks: x.group.setPicks,
                  onGroupMenu: x.group.openMenu
                }}
              />
            </ReactFlowProvider>
          )}
        </div>
        {draft ? (
          <EditorInspector
            draft={draft}
            selected={selected}
            gaps={gaps}
            routes={routes}
            onRoute={(edgeKey, r) => {
              beforeRoute()
              route(edgeKey, r)
            }}
            steps={allSteps}
            workflows={allWorkflows}
            expanded={expanded}
            onToggle={layout.toggleGroup}
            show={fresh ? undefined : shown}
            onDraft={edit}
            onClose={() => setSelected(null)}
            onFillPrompt={io.fillNodePrompt}
            onEditStep={stepEdit.open}
            onOpenWorkflow={switchTo}
          />
        ) : null}
      </div>
      {stepEdit.editing && draft
        ? p.renderStepEditor({
            stepRef: stepEdit.editing,
            workflowId: draft.id,
            takenIds: new Set(allSteps.map((e) => e.step.id)),
            onSaved: stepEdit.saved,
            onShared: () => void p.refetchSteps(),
            onClose: stepEdit.close
          })
        : null}
      <ExtraDialogs x={x} sourceId={draft?.id ?? ''} />
      <SharedWorkflowDialog
        open={io.asking}
        workflowId={draft?.id ?? ''}
        nesting={nesting}
        onOpenChange={io.setAsking}
        onAll={() => void io.save({ everywhere: true })}
        onOnly={(outer) => void io.saveFor(outer)}
        onVersion={() => void io.save({ newVersion: true })}
      />
      <DeleteWorkflowDialog
        open={io.deleting !== null}
        id={io.deleting?.id ?? ''}
        layer={shown?.layer === 'user' ? 'user' : 'project'}
        versions={shown?.versions ?? []}
        version={loaded?.version}
        busy={io.deleting?.busy ?? false}
        onConfirm={(choice) => void io.removeWorkflow(choice)}
        onCancel={() => io.setDeleting(null)}
        onOpen={(id, version) => {
          io.setDeleting(null)
          switchTo(id, version)
        }}
      />
    </section>
  )
}
