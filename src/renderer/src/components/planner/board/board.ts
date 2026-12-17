/** Where each step and gate of a task sits on the board, from `task show --json` alone. Pure, no I/O. */
import type {
  Attempt,
  StepSpec,
  Gate,
  Task,
  Step,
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
  /** The sub-workflow instance the step or gate comes from (`build`, `build.review`); '' is the top. */
  instance: string
}
export type Card =
  | (CardBase & { type: 'step'; step: Step })
  | (CardBase & { type: 'gate'; gate: Gate })

/** The instance a step or gate belongs to: the longest instance path of the task that prefixes its ID. */
export function instanceOf(task: Pick<Task, 'instances'>, key: string): string {
  let found = ''
  for (const path of Object.keys(task.instances ?? {})) {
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

/** Every instance of the task, top first then in tree order, with its steps (nested ones included) counted. */
export function instances(task: Task): Instance[] {
  const all = cards(task).filter((c) => c.type === 'step')
  return Object.entries(task.instances ?? {}).map(([path, ref]) => {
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

function finished(task: Task, key: string): boolean {
  const step = task.steps[key]
  if (step) {
    return step.status === 'completed' || step.status === 'skipped'
  }
  const gate = task.gates[key]
  return (
    !!gate &&
    (gate.skipped || (gate.resolution !== null && gate.requires.every((r) => finished(task, r))))
  )
}

function stepColumn(task: Task, key: string, step: Step): Column {
  switch (step.status) {
    case 'completed':
    case 'skipped':
      return 'done'
    case 'failed':
      return 'failed'
    case 'claimed':
    case 'split':
      return 'running'
    case 'pending':
      return task.ready.includes(key) ? 'ready' : 'blocked'
  }
}

function gateColumn(task: Task, gate: Gate): Column {
  if (gate.skipped) {
    return 'done'
  }
  const open = gate.requires.filter((r) => !finished(task, r))
  if (gate.resolution !== null) {
    return open.length ? 'blocked' : 'done'
  }
  return open.length ? 'blocked' : 'waiting'
}

/** Steps and gates in dependency order, so each column reads top to bottom like the workflow. */
export function order(task: Task): string[] {
  const requires: Record<string, string[]> = {}
  for (const [k, t] of Object.entries(task.steps)) {
    requires[k] = t.spec.requires
  }
  for (const [k, g] of Object.entries(task.gates)) {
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

export function cards(task: Task): Card[] {
  const out: Card[] = []
  for (const key of order(task)) {
    const step = task.steps[key]
    const instance = instanceOf(task, key)
    if (step) {
      out.push({
        key,
        type: 'step',
        step,
        instance,
        label: localKey(key, instance),
        column: stepColumn(task, key, step),
        skipped: step.status === 'skipped',
        waitsFor: step.blockers
      })
      continue
    }
    const gate = task.gates[key]
    if (!gate) {
      continue
    }
    out.push({
      key,
      type: 'gate',
      gate,
      instance,
      label: gate.label || localKey(key, instance),
      column: gateColumn(task, gate),
      skipped: gate.skipped,
      waitsFor: gate.requires.filter((r) => !finished(task, r))
    })
  }
  return out
}

/** The attempt a claimed step is running: the last one, with no evidence and no failure yet. */
export function openAttempt(step: Step): Attempt | undefined {
  const last = step.attempts.at(-1)
  return last && !last.evidence && !last.failure ? last : undefined
}

/** A fresh assignment ID for the next attempt: step-N, unique among earlier attempts. */
export function nextAssignment(key: string, step: Step): string {
  const used = new Set(step.attempts.map((a) => a.assignment))
  let n = step.attempts.length + 1
  while (used.has(`${key}-${n}`)) {
    n++
  }
  return `${key}-${n}`
}

/** Finished steps out of all steps, as `task list` counts them; gates are not work. */
export function progress(task: Task): { done: number; total: number } {
  const steps = cards(task).filter((c) => c.type === 'step')
  return { done: steps.filter((c) => c.column === 'done').length, total: steps.length }
}

export type NextAction =
  | { kind: 'dispatch' | 'retry'; key: string }
  | { kind: 'approve' | 'decide'; key: string; label: string }

/** What a coordinator would do next, as data; the UI words it. */
export function nextUp(task: Task): NextAction[] {
  return cards(task).flatMap((c): NextAction[] => {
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

/** The `orca dispatch` a coordinator would run for this step; only Orca knows the run and repository. */
export function dispatchCommand(options: {
  task: string
  step: string
  assignment: string
  worker: Worker | null | undefined
}): string {
  const { task, step, assignment, worker } = options
  const effort = worker?.effort ? ` --effort ${worker.effort}` : ''
  return `orca-planner orca dispatch ${task} ${step} ${assignment} --run <run-id> --repo <repo> --model ${worker?.model || '<model>'}${effort} --yes`
}

/** For a late-bound step: the role, the variant chosen and the step it pinned. */
export function roleLabel(
  def: Pick<StepSpec, 'role' | 'variant' | 'step_definition'>
): string | null {
  return def.role ? `role:${def.role} variant:${def.variant} -> ${def.step_definition}` : null
}
