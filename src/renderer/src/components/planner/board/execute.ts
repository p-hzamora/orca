/** Execute a task in Orca: domain rules and the coordinator prompt. Pure, no I/O. */
import type { Worker } from '../../../../../shared/planner/planner-types'
import type {
  ExecuteModels,
  TargetConfig,
  TargetKey
} from '../../../../../shared/planner/planner-ports'
import { isRecord } from '../../../../../shared/planner/planner-guards'

export type InstructionStep = {
  readonly kind: string
  readonly node: string | null
  /** The task the action belongs to; absent on plan-level actions such as done. */
  readonly task?: string
  readonly title?: string
  readonly commands: readonly string[]
  readonly worker?: Worker | null
}
export type Instructions = {
  readonly plan_id: string
  readonly protocol: readonly string[]
  readonly actions: readonly InstructionStep[]
  readonly blocked: readonly unknown[]
}
export type ExecuteBlock = 'outside-orca' | 'done' | 'nothing-ready' | 'no-plan'

export class InvalidInstructions extends Error {
  readonly code = 'invalid_instructions'
}

const BLOCK_TEXT: Record<ExecuteBlock, { key: string; text: string }> = {
  'outside-orca': {
    key: 'planner.execute.blocked.outsideOrca',
    text: 'Execute task runs only inside Orca.'
  },
  done: {
    key: 'planner.execute.blocked.done',
    text: 'This task is done: nothing is left to execute.'
  },
  'no-plan': {
    key: 'planner.execute.blocked.noPlan',
    text: 'The plan of this task was not found in the project plan store.'
  },
  'nothing-ready': {
    key: 'planner.execute.blocked.nothingReady',
    text: 'Nothing is ready: no step can be dispatched right now.'
  }
}

function stringList(value: unknown, what: string): string[] {
  if (value === undefined) {
    return []
  }
  if (!Array.isArray(value) || value.some((x) => typeof x !== 'string')) {
    throw new InvalidInstructions(`Instructions: ${what} must be a list of strings.`)
  }
  return value.filter((x): x is string => typeof x === 'string')
}

function toWorker(value: unknown): Worker | null | undefined {
  if (value === undefined || value === null) {
    return value
  }
  if (!isRecord(value)) {
    throw new InvalidInstructions('Instructions: step worker must be an object or null.')
  }
  const { model, effort } = value
  return {
    ...(typeof model === 'string' || model === null ? { model } : {}),
    ...(typeof effort === 'string' || effort === null ? { effort } : {})
  }
}

function toStep(raw: unknown): InstructionStep {
  if (!isRecord(raw)) {
    throw new InvalidInstructions('Instructions: a step must be an object.')
  }
  const { kind, node, title } = raw
  if (typeof kind !== 'string') {
    throw new InvalidInstructions('Instructions: a step has no kind.')
  }
  if (node !== null && node !== undefined && typeof node !== 'string') {
    throw new InvalidInstructions('Instructions: step node must be a string or null.')
  }
  if (title !== undefined && typeof title !== 'string') {
    throw new InvalidInstructions('Instructions: step title must be a string.')
  }
  const worker = toWorker(raw.worker)
  return {
    kind,
    node: node ?? null,
    ...(typeof raw.task === 'string' && { task: raw.task }),
    ...(title !== undefined && { title }),
    commands: stringList(raw.commands, 'step commands'),
    ...(worker !== undefined && { worker })
  }
}

/** Runtime guard for the `instructions --json` result: the boundary for the planning read. */
export function toInstructions(raw: unknown): Instructions {
  if (!isRecord(raw)) {
    throw new InvalidInstructions('Instructions: expected an object.')
  }
  if (typeof raw.plan_id !== 'string') {
    throw new InvalidInstructions('Instructions: plan_id must be a string.')
  }
  if (!Array.isArray(raw.actions)) {
    throw new InvalidInstructions('Instructions: actions must be a list.')
  }
  if (raw.blocked !== undefined && !Array.isArray(raw.blocked)) {
    throw new InvalidInstructions('Instructions: blocked must be a list.')
  }
  return {
    plan_id: raw.plan_id,
    protocol: stringList(raw.protocol, 'protocol'),
    actions: raw.actions.map(toStep),
    blocked: Array.isArray(raw.blocked) ? raw.blocked : []
  }
}

/** A plan's instructions narrowed to one task: plan-level actions (no task) stay. */
export function instructionsForTask(i: Instructions, taskId: string): Instructions {
  return { ...i, actions: i.actions.filter((a) => a.task === undefined || a.task === taskId) }
}

export function dispatchSteps(i: Instructions): InstructionStep[] {
  return i.actions.filter((s) => s.kind === 'dispatch')
}

export function coordinatorSteps(i: Instructions): InstructionStep[] {
  return i.actions.filter((s) => s.kind === 'decide' || s.kind === 'approve')
}

/** The message the coordinator terminal starts with: it creates the Run and dispatches on the worker model. */
export function buildCoordinatorPrompt(options: {
  task: string
  plan?: string
  models: ExecuteModels
  steps: readonly InstructionStep[]
}): string {
  const { task, plan = task, models, steps } = options
  const effort = models.effort
    ? ` Pass --effort ${models.effort} with every dispatch.`
    : steps.some((s) => s.worker?.effort)
      ? ' Pass --effort when a step declares one.'
      : ''
  return (
    `/orca-planner run task ${task} of plan ${plan} to the end. First create your own Orca run, ` +
    `then dispatch every ready step to Orca workers with --model ${models.worker}.${effort} ` +
    'Record each outcome, resolve decisions, and repeat instructions until the task is done.'
  )
}

/** What the user must be asked for: only the repository; the worker model comes from the dialog's menu. */
export function missingTargets(cfg: TargetConfig): TargetKey[] {
  return cfg.repo ? [] : ['repo']
}

export function validTargetValue(v: string): boolean {
  return (
    v !== '' &&
    !v.startsWith('-') &&
    ![...v].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)
  )
}

export function executeBlockReason(options: {
  inOrca: boolean
  instructions: Instructions | undefined
  orcaReason?: string
  planFound?: boolean
}): { block: ExecuteBlock; tooltipKey: string; tooltipDefault: string } | null {
  const { inOrca, instructions, orcaReason, planFound = true } = options
  const reason = (
    block: ExecuteBlock
  ): { block: ExecuteBlock; tooltipKey: string; tooltipDefault: string } => ({
    block,
    tooltipKey: BLOCK_TEXT[block].key,
    tooltipDefault: block === 'outside-orca' && orcaReason ? orcaReason : BLOCK_TEXT[block].text
  })
  if (!inOrca) {
    return reason('outside-orca')
  }
  if (!planFound) {
    return reason('no-plan')
  }
  if (instructions === undefined) {
    return null
  }
  if (instructions.actions.length > 0 && instructions.actions.every((s) => s.kind === 'done')) {
    return reason('done')
  }
  if (dispatchSteps(instructions).length === 0 && coordinatorSteps(instructions).length === 0) {
    return reason('nothing-ready')
  }
  return null
}
