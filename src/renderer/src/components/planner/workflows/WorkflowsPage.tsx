/* eslint-disable max-lines -- Why: the page owns draft, history, expansion and CLI state that the toolbar, canvas and inspector all read, so one component keeps their update order in one place. */
import { ReactFlowProvider } from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { StepEntry, WorkflowShow } from '../../../../../shared/planner/planner-types'
import { toastError, toastOk } from '../lib/toasts'
import { useCli } from '../lib/use-cli'
import { PlannerPanelEmpty } from '../panels/PlannerPanelEmpty'
import { ProblemsPanel } from './ProblemsPanel'
import { WorkflowsToolbar } from './WorkflowsToolbar'
import { DeleteWorkflowDialog } from './DeleteWorkflowDialog'
import { DiscardChangesDialog } from './DiscardChangesDialog'
import { FlowCanvas } from './FlowCanvas'
import { Inspector } from './inspector'
import { defaultSize, type Box, type Size, type TerminalText } from './layout'
import {
  emptyDraft,
  fromWorkflow,
  nodeFromRole,
  nodeFromStep,
  nodeFromWorkflow,
  problems,
  removeElements,
  roleOf,
  rolesOf,
  terminals,
  terminalEdgeId,
  START,
  END,
  toYaml,
  type Direction,
  type Draft,
  type DraftNode,
  type Point
} from './model'
import { pageLayout, type PageResult } from './page/fold'
import { checkPage, screenPage, type PageSpec } from './page/page'
import { loadTarget, saveTarget, type Target } from './page/settings'
import { Palette } from './Palette'
import { makeRoom } from './room'
import { pruneRoutes, type Route, type Routes } from './route'
import {
  loadExpansion,
  prune,
  rebase,
  refsToLoad,
  toggle,
  workflowRef,
  type Expansion
} from './subflow'
import { buildGroup, type GroupLayout } from './subflow-group'
import { fillPrompt } from './prompt-fill'
import { run, toCliError } from '../lib/planner-client'
import {
  allIssues,
  deleteWorkflow,
  saveWorkflow,
  validateDraft,
  type Issue,
  type Scope
} from './workflow-actions'
import './workflow-canvas.css'

type Listing = { workflows: WorkflowShow[] }

const DIRECTION_KEY = 'orca-planner:direction'
const TEXT_KEY = 'orca-planner:terminal-text'

function savedDirection(): Direction {
  return localStorage.getItem(DIRECTION_KEY) === 'LR' ? 'LR' : 'TB'
}
function savedText(): TerminalText {
  return localStorage.getItem(TEXT_KEY) === 'vertical' ? 'vertical' : 'horizontal'
}

const edgeIds = (d: Draft): string[] => {
  const { starts, ends } = terminals(d)
  return [
    ...d.edges.map((e) => `${e.source}->${e.target}`),
    ...starts.map((id) => terminalEdgeId(START, id)),
    ...ends.map((id) => terminalEdgeId(id, END))
  ]
}

/** The positions kept for nodes inside expanded sub-workflows: their keys are instance paths. */
const innerOf = (p: Record<string, Point>): Record<string, Point> =>
  Object.fromEntries(Object.entries(p).filter(([k]) => k.includes('.')))

type Pending = {
  path: string
  top: Record<string, Box>
  level: Record<string, Box> | null
  innerDone: boolean
}

type Snapshot = {
  draft: Draft
  positions: Record<string, Point>
  routes: Routes
  expanded: Set<string>
  foldLen: number | null
}

const typing = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement &&
  (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

export function WorkflowsPage(): React.JSX.Element {
  const t = useTranslate()
  const list = useCli<Listing>(['workflow', 'list'])
  const steps = useCli<{ steps: StepEntry[] }>(['step', 'list'])
  const [picked, setPicked] = useState<string | null>(null)
  const [version, setVersion] = useState<number | null>(null)
  const [fresh, setFresh] = useState<{ id: string; scope: Scope } | null>(null)
  const ids = list.data?.workflows.map((w) => w.workflow.id) ?? []
  const current = fresh?.id ?? picked ?? ids[0] ?? null
  const show = useCli<WorkflowShow>(
    current && !fresh
      ? ['workflow', 'show', current, ...(version !== null ? ['--version', String(version)] : [])]
      : null
  )

  const [draft, setDraft] = useState<Draft | null>(null)
  const [positions, setPositions] = useState<Record<string, Point>>({})
  const [routes, setRoutes] = useState<Routes>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [yaml, setYaml] = useState(false)
  const [issues, setIssues] = useState<Issue[] | null>(null)
  const [naming, setNaming] = useState(false)
  const [discard, setDiscard] = useState<(() => void) | null>(null)
  const [deleting, setDeleting] = useState<{ id: string; busy: boolean } | null>(null)
  const [direction, setDirection] = useState<Direction>(savedDirection)
  const [terminalText, setTerminalText] = useState<TerminalText>(savedText)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [expansions, setExpansions] = useState<Record<string, Expansion>>({})
  const pending = useRef<Pending | null>(null)
  const [target, setTarget] = useState<Target>(loadTarget)
  const canvasBox = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<number | null>(null)
  const [foldLen, setFoldLen] = useState<number | null>(null)

  const past = useRef<Snapshot[]>([])
  const future = useRef<Snapshot[]>([])
  const lastPush = useRef(0)
  const [, setDepth] = useState(0)
  const now = useRef<Snapshot | null>(null)
  now.current = draft ? { draft, positions, routes, expanded, foldLen } : null
  const remember = useCallback((coalesce = true) => {
    const at = Date.now()
    const snap = now.current
    if (!snap || (coalesce && at - lastPush.current < 600)) {
      return
    }
    lastPush.current = at
    past.current = [...past.current.slice(-99), snap]
    future.current = []
    setDepth((n) => n + 1)
  }, [])
  const forget = (): void => {
    past.current = []
    future.current = []
    setDepth((n) => n + 1)
  }
  const step = useCallback((from: React.RefObject<Snapshot[]>, to: React.RefObject<Snapshot[]>) => {
    const snap = from.current.at(-1)
    if (!snap || !now.current) {
      return
    }
    from.current = from.current.slice(0, -1)
    to.current = [...to.current, now.current]
    if (snap.draft !== now.current.draft) {
      setDraft(snap.draft)
      setDirty(true)
      setIssues(null)
    }
    setPositions(snap.positions)
    setRoutes(snap.routes)
    setExpanded(snap.expanded)
    setFoldLen(snap.foldLen)
    lastPush.current = 0
    setDepth((n) => n + 1)
  }, [])
  const undo = useCallback(() => step(past, future), [step])
  const redo = useCallback(() => step(future, past), [step])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || typing(e.target) || yaml) {
        return
      }
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        undo()
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        redo()
      } else {
        return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, yaml])

  const route = useCallback((edgeId: string, r: Route | null) => {
    setRoutes((all) => {
      const { [edgeId]: _, ...rest } = all
      return r ? { ...rest, [edgeId]: r } : rest
    })
  }, [])
  const beforeRoute = useCallback(() => remember(false), [remember])

  const sizes = useRef<Record<string, Size>>({})
  const unmeasured = useRef<string | null>(null)
  const pageOf = (tg: Target): PageSpec | null =>
    tg === 'screen'
      ? screenPage({
          width: canvasBox.current?.clientWidth ?? 0,
          height: canvasBox.current?.clientHeight ?? 0
        })
      : tg && !checkPage(tg).length
        ? tg
        : null
  const page = pageOf(target)
  const sheet = target === 'screen' ? null : page

  const inner = innerOf(positions)
  const innerKey = JSON.stringify(inner)
  const groupsWith = (
    open: Set<string>,
    nodes: Draft['nodes'],
    dir: Direction,
    maxLen: number | null,
    moved: Record<string, Point> = {},
    text: TerminalText = terminalText
  ): Record<string, GroupLayout> => {
    const out: Record<string, GroupLayout> = {}
    for (const n of nodes) {
      const ref = workflowRef(n.uses)
      const exp = ref && open.has(n.id) ? expansions[ref] : undefined
      if (exp) {
        out[n.id] = buildGroup(rebase(exp, n.id), n.id, open, dir, { maxLen, moved, text })
      }
    }
    return out
  }
  const groups = useMemo(
    () => groupsWith(expanded, draft?.nodes ?? [], direction, foldLen, inner),
    [draft?.nodes, expanded, expansions, direction, foldLen, innerKey, terminalText] // eslint-disable-line react-hooks/exhaustive-deps
  )
  const sizesNow = (gs: Record<string, GroupLayout> = groups): Record<string, Size> => {
    const all = { ...sizes.current }
    for (const [id, g] of Object.entries(gs)) {
      all[id] = g.size
    }
    return all
  }
  const autoLayout = (
    d: Draft,
    dir: Direction,
    pg: PageSpec | null,
    open: Set<string> = expanded,
    text: TerminalText = terminalText
  ): PageResult =>
    pageLayout(
      d,
      dir,
      pg,
      (maxLen) => groupsWith(open, d.nodes, dir, maxLen, {}, text),
      sizes.current,
      text
    )
  const relayoutAll = (
    d: Draft,
    dir: Direction,
    pg: PageSpec | null,
    text: TerminalText = terminalText
  ): void => {
    const r = autoLayout(d, dir, pg, expanded, text)
    setPositions(r.positions)
    setRoutes(r.routes)
    setFoldLen(r.maxLen)
  }
  const measured = (s: Record<string, Size>): void => {
    sizes.current = {
      ...sizes.current,
      ...Object.fromEntries(Object.entries(s).filter(([id]) => !groups[id]))
    }
    if (draft && unmeasured.current === draft.id) {
      unmeasured.current = null
      relayoutAll(draft, direction, page)
    }
  }

  const wanted = draft ? refsToLoad(expanded, draft.nodes).filter((r) => !expansions[r]) : []
  useEffect(() => {
    for (const ref of wanted) {
      loadExpansion(ref).then(
        (exp) => setExpansions((all) => ({ ...all, [ref]: exp })),
        (error: unknown) => {
          pending.current = null
          setExpanded(
            (e) =>
              new Set(
                [...e].filter(
                  (p) =>
                    !draft?.nodes.some(
                      (n) => n.id === p.split('.')[0] && workflowRef(n.uses) === ref
                    )
                )
              )
          )
          toastError(toCliError(error))
        }
      )
    }
  }, [wanted.join(' ')]) // eslint-disable-line react-hooks/exhaustive-deps

  const levelBoxes = (gs: Record<string, GroupLayout>, path: string): Record<string, Box> => {
    const top = gs[path.split('.')[0]]
    if (!top) {
      return {}
    }
    return Object.fromEntries(
      top.children
        .filter((c) => c.parent === path && !c.id.includes('::'))
        .map((c) => [
          c.id,
          {
            ...c.position,
            ...(c.type === 'group'
              ? c.size
              : c.type === 'node'
                ? defaultSize(c.item.kind)
                : { width: 56, height: 22 })
          }
        ])
    )
  }
  const topBoxes = (gs: Record<string, GroupLayout>): Record<string, Box> => {
    const all = sizesNow(gs)
    return Object.fromEntries(
      (draft?.nodes ?? [])
        .filter((n) => positions[n.id])
        .map((n) => [n.id, { ...positions[n.id], ...(all[n.id] ?? defaultSize(n.kind)) }])
    )
  }
  useEffect(() => {
    const p = pending.current
    if (!p || !draft || wanted.length) {
      return
    }
    const parent = p.path.includes('.') ? p.path.slice(0, p.path.lastIndexOf('.')) : null
    if (!p.innerDone) {
      p.innerDone = true
      if (parent && p.level) {
        const after = levelBoxes(groups, parent)[p.path]
        const before = p.level[p.path]
        if (after && before && (after.width !== before.width || after.height !== before.height)) {
          const moved = makeRoom(p.level, p.path, before, after)
          setPositions((all) => ({ ...all, ...moved }))
          return
        }
      }
    }
    pending.current = null
    const id = p.path.split('.')[0]
    const before = p.top[id]
    const after = sizesNow()[id]
    if (!before || !after || (before.width === after.width && before.height === after.height)) {
      return
    }
    const moved = makeRoom(p.top, id, before, after)
    setPositions((all) => ({ ...all, ...moved }))
  }, [groups, wanted.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggleGroup = useCallback(
    (path: string) => {
      remember(false)
      const parent = path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : null
      const hasMoved =
        !!parent &&
        Object.keys(innerOf(now.current?.positions ?? {})).some(
          (k) => k.startsWith(`${parent}.`) && !k.slice(parent.length + 1).includes('.')
        )
      pending.current = {
        path,
        top: topBoxes(groups),
        level: hasMoved && parent ? levelBoxes(groups, parent) : null,
        innerDone: false
      }
      setExpanded((e) => toggle(e, path))
    },
    [remember, groups, positions] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const turn = (next: Direction): void => {
    setDirection(next)
    localStorage.setItem(DIRECTION_KEY, next)
    if (draft) {
      remember(false)
      relayoutAll(draft, next, page)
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
      relayoutAll(draft, direction, page, next)
    }
  }
  const changeTarget = (tg: Target): void => {
    setTarget(tg)
    saveTarget(tg)
    if (!draft || (tg && tg !== 'screen' && checkPage(tg).length)) {
      return
    }
    remember(false)
    relayoutAll(draft, direction, pageOf(tg))
  }

  const gaps = useMemo(() => (fresh ? [] : (show.data?.incomplete_steps ?? [])), [fresh, show.data])
  const shown = show.data?.workflow
  useEffect(() => {
    if (!shown || dirty) {
      return
    }
    const d = fromWorkflow(shown)
    const same = d.id === draft?.id
    const open = same ? expanded : new Set<string>()
    const auto = autoLayout(d, direction, page, open)
    setDraft(d)
    if (!same) {
      setExpanded(new Set())
    }
    setPositions(auto.positions)
    setFoldLen(auto.maxLen)
    setRoutes(pruneRoutes(auto.routes, edgeIds(d)))
    unmeasured.current = d.id
    forget()
    setIssues(gaps.length ? problems(d, gaps) : null)
  }, [shown]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!fresh) {
      return
    }
    setDraft(emptyDraft(fresh.id))
    setExpanded(new Set())
    setPositions({})
    setRoutes({})
    setDirty(true)
    forget()
  }, [fresh])

  const edit = (d: Draft): void => {
    remember()
    const repointed = d.nodes.find(
      (n) => expanded.has(n.id) && draft?.nodes.find((m) => m.id === n.id)?.uses !== n.uses
    )
    if (repointed) {
      pending.current = { path: repointed.id, top: topBoxes(groups), level: null, innerDone: true }
    }
    setExpanded((e) => prune(e, d.nodes))
    setDraft(d)
    setRoutes((all) => pruneRoutes(all, edgeIds(d)))
    setDirty(true)
    setIssues(null)
  }

  const allSteps = steps.data?.steps ?? []
  const issuesKey = JSON.stringify(issues ?? [])
  const [hiddenFor, setHiddenFor] = useState<string | null>(null)
  const problemsHidden = hiddenFor === issuesKey
  const flagged = useMemo(
    () => new Set((issues ?? []).map((i) => i.node).filter((n): n is string => !!n)),
    [issues]
  )
  const node = draft?.nodes.find((n) => n.id === selected) ?? null
  const incompleteIssues = (d: Draft): Issue[] => problems(d, gaps).slice(problems(d).length)
  const edge = draft?.edges.find((e) => `${e.source}->${e.target}` === selected) ?? null
  const focus = node ?? edge
  const allWorkflows = list.data?.workflows ?? []

  const addStep = (ref: string, at?: Point): void => {
    if (!draft) {
      return
    }
    const taken = draft.nodes.map((x) => x.id)
    let n: DraftNode
    const sub = workflowRef(ref)
    if (sub) {
      const entry = allWorkflows.find((w) => w.workflow.id === sub.split('@')[0])
      if (!entry) {
        return
      }
      n = nodeFromWorkflow(entry, taken, Number(sub.split('@')[1]))
    } else if (roleOf(ref) !== null) {
      const role = rolesOf(allSteps).find((r) => r.role === roleOf(ref))
      if (!role) {
        return
      }
      n = nodeFromRole(role, taken)
    } else {
      const entry = allSteps.find((s) => `${s.step.id}@${s.step.version}` === ref)
      if (!entry) {
        return
      }
      n = nodeFromStep(entry.step, taken)
    }
    const xs = draft.nodes.map((m) => positions[m.id]).filter(Boolean)
    const spot =
      at ??
      (direction === 'TB'
        ? {
            x: Math.max(0, ...xs.map((p) => p.x)) + 200,
            y: xs.length ? Math.min(...xs.map((p) => p.y)) : 0
          }
        : {
            x: xs.length ? Math.min(...xs.map((p) => p.x)) : 0,
            y: Math.max(0, ...xs.map((p) => p.y)) + 120
          })
    remember(false)
    setPositions({ ...positions, [n.id]: spot })
    lastPush.current = Date.now()
    edit({ ...draft, nodes: [...draft.nodes, n] })
    setSelected(n.id)
  }

  const checks = useRef(0)
  const [checking, setChecking] = useState(false)
  const validate = async ({ live = false } = {}): Promise<boolean> => {
    if (!draft) {
      return false
    }
    const id = ++checks.current
    if (!live) {
      setHiddenFor(null)
    }
    const local = problems(draft)
    if (local.length && !live) {
      setIssues([...local, ...incompleteIssues(draft)])
      return false
    }
    setChecking(true)
    const result = await validateDraft(draft, live)
    if (id === checks.current) {
      setChecking(false)
    }
    if (result.ok) {
      if (id !== checks.current) {
        return !local.length
      }
      const found = [...local, ...incompleteIssues(draft)]
      setIssues(found.length ? found : local)
      if (!live) {
        toastOk(t('planner.workflows.valid', '{{value0}} is valid', { value0: draft.id }))
      }
      return !local.length
    }
    if (id !== checks.current) {
      return false
    }
    setIssues([...allIssues(draft, result.issues), ...incompleteIssues(draft)])
    if (!live) {
      toastError(result.error)
    }
    return false
  }

  const yamlText = draft ? toYaml(draft) : ''
  useEffect(() => {
    if (!draft || !dirty) {
      return
    }
    const timer = setTimeout(() => void validate({ live: true }), 700)
    return () => clearTimeout(timer)
  }, [yamlText, dirty]) // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (): Promise<void> => {
    if (!draft || !(await validate())) {
      return
    }
    const known = ids.includes(draft.id)
    const scope: Scope = (fresh ? fresh.scope : show.data?.layer) === 'user' ? 'user' : 'project'
    const outcome = await saveWorkflow(draft, known, scope).then(
      (saved) => ({ saved }),
      (error: unknown) => ({ error: toCliError(error) })
    )
    if ('error' in outcome) {
      toastError(outcome.error)
      return
    }
    toastOk(
      t('planner.workflows.saved', 'Saved {{value0}} as version {{value1}}', {
        value0: draft.id,
        value1: outcome.saved.workflow.version
      })
    )
    setDirty(false)
    setFresh(null)
    setPicked(draft.id)
    setVersion(null)
    await Promise.all([list.refetch(), show.refetch()])
  }

  const pickVersion = (v: number): void => {
    if (dirty) {
      setDiscard(() => () => pickVersion2(v))
      return
    }
    pickVersion2(v)
  }
  const pickVersion2 = (v: number): void => {
    setDirty(false)
    setVersion(v)
  }

  const switchTo = (id: string): void => {
    if (dirty) {
      setDiscard(() => () => switchTo2(id))
      return
    }
    switchTo2(id)
  }
  const switchTo2 = (id: string): void => {
    setDirty(false)
    setSelected(null)
    setIssues(null)
    setFresh(null)
    setVersion(null)
    if (id === '+new') {
      setNaming(true)
      return
    }
    setPicked(id)
  }

  const removeWorkflow = async (): Promise<void> => {
    if (!deleting) {
      return
    }
    setDeleting({ ...deleting, busy: true })
    const error = await deleteWorkflow(
      deleting.id,
      show.data?.layer === 'user' ? 'user' : 'project'
    ).then(
      () => null,
      (e: unknown) => toCliError(e)
    )
    setDeleting(null)
    if (error) {
      toastError(error)
      return
    }
    toastOk(t('planner.workflows.deleted', 'Deleted {{value0}}', { value0: deleting.id }))
    setDirty(false)
    setSelected(null)
    setIssues(null)
    setPicked(null)
    setDraft(null)
    await list.refetch()
  }

  const incomplete = node ? gaps.find((g) => g.node === node.id) : undefined
  const fillNodePrompt = async (
    nodeKey: string,
    stepRef: string,
    fields: { prompt: string; doneWhen: string[] }
  ): Promise<void> => {
    if (!draft) {
      return
    }
    const entry = await run<StepEntry>(['step', 'show', stepRef.split('@')[0]])
    await fillPrompt(draft, nodeKey, entry.step, fields, run)
    toastOk(
      t('planner.workflows.promptSaved', 'Saved the prompt of {{value0}}', {
        value0: entry.step.id
      })
    )
    setDirty(false)
    await Promise.all([show.refetch(), steps.refetch()])
  }

  const loaded = show.data?.workflow
  const versions = show.data?.versions ?? []
  const shownVersion = loaded?.version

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

  return (
    <section
      aria-label={t('planner.workflows.title', 'Workflows')}
      className="flex min-h-0 flex-1 flex-col"
    >
      <WorkflowsToolbar
        naming={naming}
        ids={ids}
        allWorkflows={allWorkflows}
        fresh={fresh}
        current={current}
        loaded={loaded}
        versions={versions}
        shownVersion={shownVersion}
        dirty={dirty}
        issues={issues}
        checking={checking}
        problemsHidden={problemsHidden}
        hasDraft={!!draft}
        yaml={yaml}
        direction={direction}
        terminalText={terminalText}
        target={target}
        fit={fit}
        canUndo={past.current.length > 0}
        canRedo={future.current.length > 0}
        onCancelNaming={() => setNaming(false)}
        onCreate={(id, scope) => {
          setNaming(false)
          setFresh({ id, scope })
          setSelected(null)
        }}
        onSwitch={switchTo}
        onPickVersion={pickVersion}
        onToggleProblems={() => setHiddenFor(problemsHidden ? null : issuesKey)}
        onDelete={() => current && setDeleting({ id: current, busy: false })}
        onUndo={undo}
        onRedo={redo}
        onTurn={turn}
        onText={changeText}
        onTarget={changeTarget}
        onYaml={() => setYaml(!yaml)}
        onValidate={() => void validate()}
        onSave={() => void save()}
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
          {!draft ? (
            <div
              role="status"
              className="grid h-full place-items-center p-6 text-center text-xs text-muted-foreground"
            >
              {show.error ? show.error.message : t('planner.workflows.loading', 'Loading…')}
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
                onSizes={measured}
                routes={routes}
                onRoute={route}
                onBeforeRoute={beforeRoute}
                groups={groups}
                onToggle={toggleGroup}
                page={sheet}
                terminalText={terminalText}
                onFit={setFit}
              />
            </ReactFlowProvider>
          )}
        </div>
        {draft ? (
          <aside
            aria-label={t('planner.workflows.inspector.label2', 'Inspector')}
            className={cn(
              'max-h-[45vh] shrink-0 overflow-y-auto scrollbar-sleek border-t border-border p-4 @3xl/rail-page:max-h-none @3xl/rail-page:w-80 @3xl/rail-page:border-t-0 @3xl/rail-page:border-l',
              focus && 'bg-card'
            )}
          >
            <Inspector
              draft={draft}
              node={node}
              edge={edge}
              route={edge ? routes[`${edge.source}->${edge.target}`] : undefined}
              onRoute={(r) => {
                if (edge) {
                  beforeRoute()
                  route(`${edge.source}->${edge.target}`, r)
                }
              }}
              steps={allSteps}
              workflows={allWorkflows}
              expanded={!!node && expanded.has(node.id)}
              onToggle={toggleGroup}
              show={fresh ? undefined : show.data}
              onDraft={edit}
              onClose={() => setSelected(null)}
              incomplete={incomplete}
              onFillPrompt={
                incomplete && node
                  ? (fields) => fillNodePrompt(node.id, incomplete.step, fields)
                  : undefined
              }
            />
          </aside>
        ) : null}
      </div>
      <DiscardChangesDialog
        open={discard !== null}
        onCancel={() => setDiscard(null)}
        onConfirm={() => {
          const go = discard
          setDiscard(null)
          go?.()
        }}
      />
      <DeleteWorkflowDialog
        id={deleting?.id ?? null}
        layer={show.data?.layer}
        busy={deleting?.busy ?? false}
        onConfirm={() => void removeWorkflow()}
        onCancel={() => setDeleting(null)}
      />
    </section>
  )
}
