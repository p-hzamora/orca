/** Where each task and gate of a plan sits on the board, from `plan show --json` alone. Pure, no I/O. */
import type {
  Attempt,
  Definition,
  Gate,
  Plan,
  Task,
  Worker
} from '../../../../../shared/planner/planner-types'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import { agentOfModel } from '../agents/agent-models'

export type Column = 'blocked' | 'ready' | 'running' | 'waiting' | 'failed' | 'done'

export type ColumnSpec = {
  readonly id: Column
  readonly labelKey: string
  readonly labelDefault: string
  readonly dotClass: string
}

export const COLUMNS: readonly ColumnSpec[] = [
  {
    id: 'blocked',
    labelKey: 'planner.board.column.blocked',
    labelDefault: 'Blocked',
    dotClass: 'bg-muted-foreground'
  },
  {
    id: 'ready',
    labelKey: 'planner.board.column.ready',
    labelDefault: 'Ready',
    dotClass: 'bg-callout-note'
  },
  {
    id: 'running',
    labelKey: 'planner.board.column.running',
    labelDefault: 'In progress',
    dotClass: 'bg-status-warning'
  },
  {
    id: 'waiting',
    labelKey: 'planner.board.column.waiting',
    labelDefault: 'Needs you',
    dotClass: 'bg-agent-question'
  },
  {
    id: 'failed',
    labelKey: 'planner.board.column.failed',
    labelDefault: 'Failed',
    dotClass: 'bg-destructive'
  },
  {
    id: 'done',
    labelKey: 'planner.board.column.done',
    labelDefault: 'Done',
    dotClass: 'bg-status-success'
  }
]

type CardBase = {
  key: string
  column: Column
  skipped: boolean
  label: string
  waitsFor: string[]
  /** The sub-workflow instance the task or gate comes from (`build`, `build.review`); '' is the top. */
  instance: string
}
export type Card =
  | (CardBase & { type: 'task'; task: Task })
  | (CardBase & { type: 'gate'; gate: Gate })

/** The instance a task or gate belongs to: the longest instance path of the plan that prefixes its ID. */
export function instanceOf(plan: Pick<Plan, 'instances'>, key: string): string {
  let found = ''
  for (const path of Object.keys(plan.instances ?? {})) {
    if (path && key.startsWith(`${path}.`) && path.length > found.length) {
      found = path
    }
  }
  return found
}

/** The ID inside its instance: `build.specify` in `build` is `specify`. */
export function localKey(key: string, instance: string): string {
  return instance ? key.slice(instance.length + 1) : key
}

export type Instance = { path: string; ref: string; depth: number; done: number; total: number }

/** An instance includes the instances nested in it; '' (the top) is the top workflow's own nodes only. */
export function inInstance(instance: string, path: string): boolean {
  return instance === path || (path !== '' && instance.startsWith(`${path}.`))
}

/** Every instance of the plan, top first then in tree order, with its tasks (nested ones included) counted. */
export function instances(plan: Plan): Instance[] {
  const all = cards(plan).filter((c) => c.type === 'task')
  return Object.entries(plan.instances ?? {}).map(([path, ref]) => {
    const mine = all.filter((c) => inInstance(c.instance, path))
    return {
      path,
      ref,
      depth: path ? path.split('.').length - 1 : 0,
      done: mine.filter((c) => c.column === 'done').length,
      total: mine.length
    }
  })
}

/** Cards of one instance (and the ones nested in it); null keeps every card. */
export function filterByInstance(all: readonly Card[], path: string | null): Card[] {
  return path === null ? [...all] : all.filter((c) => inInstance(c.instance, path))
}

/** Cards by the instance they come from, in first-seen order: for grouping a column. */
export function groupByInstance(all: readonly Card[]): { instance: string; cards: Card[] }[] {
  const groups = new Map<string, Card[]>()
  for (const c of all) {
    const list = groups.get(c.instance)
    if (list) {
      list.push(c)
    } else {
      groups.set(c.instance, [c])
    }
  }
  return [...groups].map(([instance, grouped]) => ({ instance, cards: grouped }))
}

function finished(plan: Plan, key: string): boolean {
  const task = plan.tasks[key]
  if (task) {
    return task.status === 'completed' || task.status === 'skipped'
  }
  const gate = plan.gates[key]
  return (
    !!gate &&
    (gate.skipped || (gate.resolution !== null && gate.requires.every((r) => finished(plan, r))))
  )
}

function taskColumn(plan: Plan, key: string, task: Task): Column {
  switch (task.status) {
    case 'completed':
    case 'skipped':
      return 'done'
    case 'failed':
      return 'failed'
    case 'claimed':
    case 'split':
      return 'running'
    case 'pending':
      return plan.ready.includes(key) ? 'ready' : 'blocked'
  }
}

function gateColumn(plan: Plan, gate: Gate): Column {
  if (gate.skipped) {
    return 'done'
  }
  const open = gate.requires.filter((r) => !finished(plan, r))
  if (gate.resolution !== null) {
    return open.length ? 'blocked' : 'done'
  }
  return open.length ? 'blocked' : 'waiting'
}

/** Tasks and gates in dependency order, so each column reads top to bottom like the workflow. */
export function order(plan: Plan): string[] {
  const requires: Record<string, string[]> = {}
  for (const [k, t] of Object.entries(plan.tasks)) {
    requires[k] = t.definition.requires
  }
  for (const [k, g] of Object.entries(plan.gates)) {
    requires[k] = g.requires
  }
  const seen = new Set<string>()
  const out: string[] = []
  const visit = (k: string): void => {
    if (seen.has(k)) {
      return
    }
    seen.add(k)
    for (const r of requires[k] ?? []) {
      visit(r)
    }
    out.push(k)
  }
  for (const k of Object.keys(requires)) {
    visit(k)
  }
  return out
}

export function cards(plan: Plan): Card[] {
  const out: Card[] = []
  for (const key of order(plan)) {
    const task = plan.tasks[key]
    const instance = instanceOf(plan, key)
    if (task) {
      out.push({
        key,
        type: 'task',
        task,
        instance,
        label: localKey(key, instance),
        column: taskColumn(plan, key, task),
        skipped: task.status === 'skipped',
        waitsFor: task.blockers
      })
      continue
    }
    const gate = plan.gates[key]
    if (!gate) {
      continue
    }
    out.push({
      key,
      type: 'gate',
      gate,
      instance,
      label: gate.label || localKey(key, instance),
      column: gateColumn(plan, gate),
      skipped: gate.skipped,
      waitsFor: gate.requires.filter((r) => !finished(plan, r))
    })
  }
  return out
}

/** The attempt a claimed task is running: the last one, with no evidence and no failure yet. */
export function openAttempt(task: Task): Attempt | undefined {
  const last = task.attempts.at(-1)
  return last && !last.evidence && !last.failure ? last : undefined
}

/** A fresh assignment ID for the next attempt: task-N, unique among earlier attempts. */
export function nextAssignment(key: string, task: Task): string {
  const used = new Set(task.attempts.map((a) => a.assignment))
  let n = task.attempts.length + 1
  while (used.has(`${key}-${n}`)) {
    n++
  }
  return `${key}-${n}`
}

/** Finished tasks out of all tasks, as `plan list` counts them; gates are not work. */
export function progress(plan: Plan): { done: number; total: number } {
  const tasks = cards(plan).filter((c) => c.type === 'task')
  return { done: tasks.filter((c) => c.column === 'done').length, total: tasks.length }
}

export type NextAction =
  | { kind: 'dispatch' | 'retry'; key: string }
  | { kind: 'approve' | 'decide'; key: string; label: string }

/** What a coordinator would do next, as data; the UI words it. */
export function nextUp(plan: Plan): NextAction[] {
  return cards(plan).flatMap((c): NextAction[] => {
    if (c.column === 'ready') {
      return [{ kind: 'dispatch', key: c.key }]
    }
    if (c.column === 'failed') {
      return [{ kind: 'retry', key: c.key }]
    }
    if (c.column === 'waiting') {
      return [
        {
          kind: c.type === 'gate' && c.gate.kind === 'approval' ? 'approve' : 'decide',
          key: c.key,
          label: c.label
        }
      ]
    }
    return []
  })
}

export function workerLabel(worker: Worker | null | undefined): string | null {
  return [worker?.model, worker?.effort].filter(Boolean).join(' · ') || null
}

/** The agent that runs the declared model; null when nothing is declared or Orca does not list the model. */
export function workerAgent(worker: Worker | null | undefined, models?: OrcaModels): string | null {
  return worker?.model ? (agentOfModel(models, worker.model) ?? null) : null
}

/** The `orca dispatch` a coordinator would run for this task; only Orca knows the run and repository. */
export function dispatchCommand(options: {
  plan: string
  task: string
  assignment: string
  worker: Worker | null | undefined
}): string {
  const { plan, task, assignment, worker } = options
  const effort = worker?.effort ? ` --effort ${worker.effort}` : ''
  return `orca-planner orca dispatch ${plan} ${task} ${assignment} --run <run-id> --repo <repo> --model ${worker?.model || '<model>'}${effort} --yes`
}

/** For a late-bound task: the role, the variant chosen and the step it pinned. */
export function roleLabel(def: Pick<Definition, 'role' | 'variant' | 'step'>): string | null {
  return def.role ? `role:${def.role} variant:${def.variant} -> ${def.step}` : null
}

/** English text of the brief explanation; the feature that shows it translates it under its own key. */
export const BRIEF_HINT =
  "The brief is the full message an executor receives, not a summary: the step's instructions plus the plan's request, inputs, parameters and checks."
