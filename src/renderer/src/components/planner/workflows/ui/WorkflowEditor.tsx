import { ReactFlowProvider } from '@xyflow/react'
import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  StepDefinitionEntry,
  WorkflowShow
} from '../../../../../../shared/planner/planner-types'
import { SidePanel } from '../../ui/SidePanel'
import { ProblemsPanel } from './ProblemsPanel'
import { WorkflowsToolbar } from './WorkflowsToolbar'
import { DeleteWorkflowDialog } from './DeleteWorkflowDialog'
import { guardPlannerLeave, useUnsavedPlannerChanges } from '../../lib/unsaved-changes'
import { FlowCanvas } from './FlowCanvas'
import { Inspector } from '../inspector'
import type { TerminalText } from '../model/layout'
import { removeElements, toYaml, type Direction, type Draft, type Point } from '../model/model'
import { screenPage, checkPage, type PageSpec } from '../page/page'
import { loadTarget, saveTarget, type Target } from '../page/settings'
import { Palette } from './Palette'
import { prune } from '../model/subflow'
import { pruneRoutes, type Route, type Routes } from '../model/route'
import { edgeIds, initialDoc, type Fresh } from '../model/editor-init'
import { nextSpot, nodeForRef } from '../model/add-step'
import { ExtraDialogs } from '../wiring/ExtraDialogs'
import { ToolbarExtras } from '../wiring/ToolbarExtras'
import { useEditorExtras } from '../wiring/use-editor-extras'
import { useCanvasLayout } from '../model/use-canvas-layout'
import { useElementSize } from '../model/use-element-size'
import { useHistory } from '../model/use-history'
import { useUndoShortcuts } from '../model/use-undo-shortcuts'
import { useWorkflowIo } from '../model/use-workflow-io'
import type { Issue, Scope } from '../model/workflow-actions'
import '../../ui/flow-canvas.css'

const DIRECTION_KEY = 'orca-planner:direction'
const TEXT_KEY = 'orca-planner:terminal-text'

const savedDirection = (): Direction => (localStorage.getItem(DIRECTION_KEY) === 'LR' ? 'LR' : 'TB')
const savedText = (): TerminalText =>
  localStorage.getItem(TEXT_KEY) === 'vertical' ? 'vertical' : 'horizontal'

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
  onSwitch: (id: string) => void
  onPickVersion: (v: number) => void
  onSaved: (id: string) => void
  onDeleted: () => void
}

export function WorkflowEditor(p: WorkflowEditorProps): React.JSX.Element {
  const t = useTranslate()
  const { shown, fresh, allSteps, allWorkflows } = p
  const gaps = useMemo(() => (fresh ? [] : (shown?.incomplete_steps ?? [])), [fresh, shown])

  const [direction, setDirection] = useState<Direction>(savedDirection)
  const [terminalText, setTerminalText] = useState<TerminalText>(savedText)
  const [target, setTarget] = useState<Target>(loadTarget)
  const [canvasBox, canvasSize] = useElementSize<HTMLDivElement>()
  const page: PageSpec | null =
    target === 'screen'
      ? screenPage(canvasSize)
      : target && !checkPage(target).length
        ? target
        : null
  const [init] = useState(() =>
    initialDoc(shown, fresh, gaps, { direction, page, text: terminalText })
  )
  const [draft, setDraft] = useState<Draft | null>(init.draft)
  const [positions, setPositions] = useState<Record<string, Point>>(init.positions)
  const [routes, setRoutes] = useState<Routes>(init.routes)
  const [foldLen, setFoldLen] = useState<number | null>(init.foldLen)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [issues, setIssues] = useState<Issue[] | null>(init.issues)
  const [selected, setSelected] = useState<string | null>(null)
  const [dirty, setDirty] = useState(!!fresh)
  const [yaml, setYaml] = useState(false)
  const [fit, setFit] = useState<number | null>(null)
  const [pageOpen, setPageOpen] = useState(false)
  const [hiddenFor, setHiddenFor] = useState<string | null>(null)

  const history = useHistory(
    draft ? { draft, positions, routes, expanded, foldLen } : null,
    (snap, from) => {
      if (snap.draft !== from.draft) {
        setDraft(snap.draft)
        setDirty(true)
        setIssues(null)
      }
      setPositions(snap.positions)
      setRoutes(snap.routes)
      setExpanded(snap.expanded)
      setFoldLen(snap.foldLen)
    }
  )
  const { remember, undo, redo } = history
  const layout = useCanvasLayout({
    draft,
    positions,
    setPositions,
    setRoutes,
    foldLen,
    setFoldLen,
    expanded,
    setExpanded,
    direction,
    terminalText,
    page,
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
    refetchList: p.refetchList,
    refetchShow: p.refetchShow,
    refetchSteps: p.refetchSteps,
    onSaved: p.onSaved,
    onDeleted: p.onDeleted
  })

  useUndoShortcuts(undo, redo, yaml)

  const route = (edgeId: string, r: Route | null): void =>
    setRoutes((all) => {
      const rest = Object.fromEntries(Object.entries(all).filter(([k]) => k !== edgeId))
      return r ? { ...rest, [edgeId]: r } : rest
    })
  const beforeRoute = (): void => remember(false)

  const turn = (next: Direction): void => {
    setDirection(next)
    localStorage.setItem(DIRECTION_KEY, next)
    if (draft) {
      remember(false)
      layout.relayoutAll(draft, next, page)
    }
  }
  const changeText = (next: TerminalText): void => {
    if (next === terminalText) {
      return
    }
    setTerminalText(next)
    localStorage.setItem(TEXT_KEY, next)
    if (draft) {
      remember(false)
      layout.relayoutAll(draft, direction, page, next)
    }
  }
  const changeTarget = (tg: Target): void => {
    setTarget(tg)
    saveTarget(tg)
    if (!draft || (tg && tg !== 'screen' && checkPage(tg).length)) {
      return
    }
    remember(false)
    const next = tg === 'screen' ? screenPage(canvasSize) : tg
    layout.relayoutAll(draft, direction, next)
  }

  const edit = (d: Draft): void => {
    remember()
    const repointed = d.nodes.find(
      (n) => expanded.has(n.id) && draft?.nodes.find((m) => m.id === n.id)?.uses !== n.uses
    )
    if (repointed) {
      layout.roomFor(repointed.id)
    }
    setExpanded((e) => prune(e, d.nodes))
    setDraft(d)
    setRoutes((all) => pruneRoutes(all, edgeIds(d)))
    setDirty(true)
    setIssues(null)
  }

  const addStep = (ref: string, at?: Point): void => {
    if (!draft) {
      return
    }
    const n = nodeForRef(
      ref,
      draft.nodes.map((x) => x.id),
      allSteps,
      allWorkflows
    )
    if (!n) {
      return
    }
    remember(false)
    setPositions({ ...positions, [n.id]: at ?? nextSpot(draft, positions, direction) })
    history.touch()
    edit({ ...draft, nodes: [...draft.nodes, n] })
    setSelected(n.id)
  }

  useUnsavedPlannerChanges(dirty)
  const guard = guardPlannerLeave
  const switchTo = (id: string): void =>
    guard(() => {
      setDirty(false)
      setSelected(null)
      setIssues(null)
      p.onSwitch(id)
    })
  const pickVersion = (v: number): void =>
    guard(() => {
      setDirty(false)
      p.onPickVersion(v)
    })

  const flagged = new Set((issues ?? []).map((i) => i.node).filter((n): n is string => !!n))
  const node = draft?.nodes.find((n) => n.id === selected) ?? null
  const edge = draft?.edges.find((e) => `${e.source}->${e.target}` === selected) ?? null
  const incomplete = node ? gaps.find((g) => g.node === node.id) : undefined
  const edgeKey = edge ? `${edge.source}->${edge.target}` : null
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
        extras={<ToolbarExtras x={x} hasDraft={!!draft} page={target === 'screen' ? null : page} />}
      />
      <div className="flex min-h-0 flex-1 flex-col @3xl/rail-page:flex-row">
        <Palette
          steps={allSteps}
          workflows={allWorkflows.filter((w) => w.workflow.id !== draft?.id)}
          onAdd={(ref) => addStep(ref)}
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
            <div
              role="status"
              className="grid h-full place-items-center p-6 text-center text-xs text-muted-foreground"
            >
              {p.loadError ?? t('planner.workflows.loading', 'Loading…')}
            </div>
          ) : yaml ? (
            <pre className="h-full overflow-auto scrollbar-sleek bg-editor-surface p-4 font-mono text-xs leading-relaxed">
              {toYaml(draft)}
            </pre>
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
          <SidePanel
            side="right"
            storageKey="inspector"
            label={t('planner.workflows.inspector.label2', 'Inspector')}
            defaultWidth={320}
            className={cn('max-h-[45vh] @3xl/rail-page:max-h-none', (node ?? edge) && 'bg-card')}
          >
            <div className="min-h-0 flex-1 scrollbar-sleek overflow-y-auto p-4 pt-0">
              <Inspector
                draft={draft}
                node={node}
                edge={edge}
                route={edgeKey ? routes[edgeKey] : undefined}
                onRoute={(r) => {
                  if (edgeKey) {
                    beforeRoute()
                    route(edgeKey, r)
                  }
                }}
                steps={allSteps}
                workflows={allWorkflows}
                expanded={!!node && expanded.has(node.id)}
                onToggle={layout.toggleGroup}
                show={fresh ? undefined : shown}
                onDraft={edit}
                onClose={() => setSelected(null)}
                incomplete={incomplete}
                onFillPrompt={
                  incomplete && node
                    ? (fields) => io.fillNodePrompt(node.id, incomplete.step, fields)
                    : undefined
                }
              />
            </div>
          </SidePanel>
        ) : null}
      </div>
      <ExtraDialogs x={x} sourceId={draft?.id ?? ''} />
      <DeleteWorkflowDialog
        id={io.deleting?.id ?? null}
        layer={shown?.layer}
        busy={io.deleting?.busy ?? false}
        onConfirm={() => void io.removeWorkflow()}
        onCancel={() => io.setDeleting(null)}
      />
    </section>
  )
}
