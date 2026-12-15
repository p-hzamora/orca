/** Execute a plan in Orca: domain rules, prompt text and dispatch argv. Pure, no I/O. */
import type { Worker } from '../../../../../shared/planner/planner-types'
import type {
  ExecuteModels,
  OrcaTarget,
  TargetConfig,
  TargetKey
} from '../../../../../shared/planner/planner-ports'
import { isRecord } from '../../../../../shared/planner/planner-guards'

export type InstructionStep = {
  readonly kind: string
  readonly node: string | null
  readonly title?: string
  readonly commands: readonly string[]
  readonly worker?: Worker | null
}
export type Instructions = {
  readonly plan_id: string
  readonly protocol: readonly string[]
  readonly steps: readonly InstructionStep[]
  readonly blocked: readonly unknown[]
}
export type ExecuteBlock = 'outside-orca' | 'done' | 'nothing-ready'

export class InvalidInstructions extends Error {
  readonly code = 'invalid_instructions'
}

export class InvalidDispatchStep extends Error {
  readonly code = 'invalid_dispatch_step'
}

const BLOCK_TEXT: Record<ExecuteBlock, { key: string; text: string }> = {
  'outside-orca': {
    key: 'planner.execute.blocked.outsideOrca',
    text: 'Execute plan runs only inside Orca.'
  },
  done: {
    key: 'planner.execute.blocked.done',
    text: 'This plan is done: nothing is left to execute.'
  },
  'nothing-ready': {
    key: 'planner.execute.blocked.nothingReady',
    text: 'Nothing is ready: no task can be dispatched right now.'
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
  if (!Array.isArray(raw.steps)) {
    throw new InvalidInstructions('Instructions: steps must be a list.')
  }
  if (raw.blocked !== undefined && !Array.isArray(raw.blocked)) {
    throw new InvalidInstructions('Instructions: blocked must be a list.')
  }
  return {
    plan_id: raw.plan_id,
    protocol: stringList(raw.protocol, 'protocol'),
    steps: raw.steps.map(toStep),
    blocked: Array.isArray(raw.blocked) ? raw.blocked : []
  }
}

export function dispatchSteps(i: Instructions): InstructionStep[] {
  return i.steps.filter((s) => s.kind === 'dispatch')
}

export function coordinatorSteps(i: Instructions): InstructionStep[] {
  return i.steps.filter((s) => s.kind === 'decide' || s.kind === 'approve')
}

/** Sets the value of `--model` (or `--model=`); appends the flag when the command has none. */
function withModel(args: string[], model: string): string[] {
  const at = args.findIndex((a) => a === '--model' || a.startsWith('--model='))
  if (at === -1) {
    return [...args, '--model', model]
  }
  if (args[at] !== '--model') {
    return [...args.slice(0, at), '--model', model, ...args.slice(at + 1)]
  }
  return [...args.slice(0, at + 1), model, ...args.slice(at + 2)]
}

/** Sets the value of `--effort` when the dialog chose one; otherwise the printed effort stays. */
function withEffort(args: string[], effort: string | undefined): string[] {
  if (!effort) {
    return args
  }
  const at = args.findIndex((a) => a === '--effort' || a.startsWith('--effort='))
  if (at === -1) {
    return [...args, '--effort', effort]
  }
  return [
    ...args.slice(0, at),
    '--effort',
    effort,
    ...args.slice(args[at] === '--effort' ? at + 2 : at + 1)
  ]
}

/** Drops `--run <run-id>` when no Run exists yet: the coordinator creates its own. */
function withoutRun(args: string[]): string[] {
  const at = args.indexOf('--run')
  return at === -1 ? args : [...args.slice(0, at), ...args.slice(at + 2)]
}

/**
 * The step's dispatch argv with its placeholders filled in. The target's model wins over the one the
 * command names (the declared worker's or `[orca] model`); a printed `--effort` stays.
 */
export function buildDispatchArgs(step: InstructionStep, target: OrcaTarget): string[] {
  const line = step.commands[0]
  if (!line || !line.trim()) {
    throw new InvalidDispatchStep(`Task ${step.node ?? '?'} has no dispatch command.`)
  }
  const tokens = line.trim().split(/\s+/)
  if (tokens[0] === 'orca-planner') {
    tokens.shift()
  }
  const values: Record<string, string> = {
    '<run-id>': target.run,
    '<repo>': target.repo,
    '<model>': target.model
  }
  let args = tokens.map((token) => {
    let out = token
    for (const [placeholder, value] of Object.entries(values)) {
      out = out.replaceAll(placeholder, value)
    }
    return out
  })
  if (target.run === '') {
    args = withoutRun(args)
  }
  return withEffort(withModel(args, target.model), target.effort)
}

/** The message the coordinator terminal starts with: it creates the Run and dispatches on the worker model. */
export function buildCoordinatorPrompt(options: {
  plan: string
  models: ExecuteModels
  steps: readonly InstructionStep[]
}): string {
  const { plan, models, steps } = options
  const effort = models.effort
    ? ` Pass --effort ${models.effort} with every dispatch.`
    : steps.some((s) => s.worker?.effort)
      ? ' Pass --effort when a task declares one.'
      : ''
  return (
    `/orca-planner run plan ${plan} to the end. First create your own Orca run, ` +
    `then dispatch every ready task to Orca workers with --model ${models.worker}.${effort} ` +
    'Record each outcome, resolve decisions, and repeat instructions until the plan is done.'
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
}): { block: ExecuteBlock; tooltipKey: string; tooltipDefault: string } | null {
  const { inOrca, instructions, orcaReason } = options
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
  if (instructions === undefined) {
    return null
  }
  if (instructions.steps.length > 0 && instructions.steps.every((s) => s.kind === 'done')) {
    return reason('done')
  }
  if (dispatchSteps(instructions).length === 0 && coordinatorSteps(instructions).length === 0) {
    return reason('nothing-ready')
  }
  return null
}
