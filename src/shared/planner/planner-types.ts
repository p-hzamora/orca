/** The parts of orca-planner's --json results the UI reads. */

export type Kind = 'task' | 'approval' | 'decision'
/** A workflow node's kind: a step kind, or `workflow` for a node that runs a whole workflow. */
export type NodeKind = Kind | 'workflow'

export type Attempt = {
  assignment: string
  worker: string
  generation: number
  evidence: {
    outputs: Record<string, string>
    criteria: Record<string, string>
    gui: Record<string, string>
  } | null
  failure: string | null
  dispatch: unknown
  /** Given back with `step release`; absent from an older engine. */
  cancelled?: boolean
}

/** A step's or node's suggestion of who runs it. */
export type Worker = { model?: string | null; effort?: string | null }

export type StepSpec = {
  id: string
  objective: string
  instructions: string
  inputs: string[]
  outputs: string[]
  criteria: string[]
  requires: string[]
  step_definition: string | null
  /** The step this one was split from; null for a step of the workflow. */
  split_from?: string | null
  writes: string[]
  profile?: Profile | null
  worker?: Worker | null
  role?: string | null
  variant?: string | null
}

export type StepStatus = 'pending' | 'claimed' | 'completed' | 'failed' | 'skipped' | 'split'

export type Step = {
  spec: StepSpec
  /** The model chosen for this task only; it wins over the workflow's in `spec`. */
  worker?: Worker | null
  blockers: string[]
  status: StepStatus
  attempts: Attempt[]
  children: string[]
}

export type Gate = {
  kind: 'approval' | 'decision'
  requires: string[]
  branches: Record<string, string[]>
  resolution: string | null
  skipped: boolean
  label: string
  /** Who settles it: a workflow rule, a person, or an agent from `decision brief`. */
  decider?: Decider
  step_definition?: string | null
  reason?: string | null
  loops?: Record<string, string[]>
  when?: Record<string, string>
  max_loops?: number
  rounds?: number
}

export type Decider = 'rule' | 'person' | 'agent'

/** The tracker ticket a task comes from; `account` is the login or workspace that reads it. */
export type TaskTicket = {
  provider: 'jira' | 'linear' | 'github' | 'gitlab'
  key: string
  url: string
  title: string
  account: string
}

export type Task = {
  id: string
  request: string
  hitl: boolean
  workflow: string | null
  /** The plan the task belongs to; null for a task outside any plan. */
  plan_id: string | null
  /** Absolute folder the task runs in; absent for a task made before projects existed. */
  project?: string
  ticket?: TaskTicket
  params: Record<string, string>
  next_step: string
  steps: Record<string, Step>
  sealed: boolean
  ready: string[]
  gates: Record<string, Gate>
  warnings: string[]
  /** With sub-workflows: every workflow version the task uses. */
  pins?: string[]
  /** With sub-workflows: instance path to the version it runs; `""` is the top workflow. */
  instances?: Record<string, string>
  /** With sub-workflows: the instance paths `--expand` accepts. */
  paths?: string[]
  mermaid?: string
}

export type PlanLinkJson = {
  readonly from_task: string
  readonly to_task: string
  readonly outputs: readonly string[]
  readonly mode: 'after-output' | 'after-task'
  readonly metadata: Readonly<Record<string, unknown>>
}

/** One task as `plan show` lists it: its steps with a status, not the full task view. */
export type PlanTask = {
  next_step: string
  workflow: string | null
  finished: boolean
  project?: string
  ready: string[]
  steps: Record<string, { status: StepStatus; blockers: string[] }>
}

/** The result of `plan show`: the plan's tasks and the links between them. */
export type Plan = {
  id: string
  /** Empty when unset; absent from an older engine. */
  name?: string
  description?: string
  hitl: boolean
  order: string[]
  links: PlanLinkJson[]
  tasks: Record<string, PlanTask>
  ready: string[]
  blocked: Record<string, string[]>
  done: boolean
  /** True until `plan compile` seals the plan. */
  open: boolean
  outcome?: string
  mermaid: string
}

/** The result of `plan refresh`: what the saved edits change in each task. */
export type RefreshedPlan = {
  id: string
  outcome: 'updated' | 'unchanged' | 'preview'
  tasks: {
    id: string
    outcome: 'updated' | 'unchanged' | 'skipped'
    workflow: string | null
    /** Steps that get new content. */
    changed: string[]
    /** Steps that ran already and stay as they were. */
    kept: string[]
    reason: string | null
  }[]
}

export type TaskSummary = {
  id: string
  request: string
  hitl: boolean
  workflow: string | null
  plan_id: string | null
  project?: string
  ticket?: TaskTicket
  next_step: string
  sealed: boolean
  statuses: Record<string, number>
  /** Claimed steps given to an Orca worker; the other claims were made by hand. */
  workers: number
  ready: string[]
  waiting: string[]
}

export type Param = {
  type: string
  default?: string | null
  description?: string
  values?: string[]
}

export type WorkflowNode = {
  kind: NodeKind
  label: string
  uses: string
  with_params: Record<string, string>
  resolve: string | null
  by?: 'person' | 'agent' | null
  when?: Record<string, string>
  max_loops?: number | null
  /** On a sub-workflow node: renames of the inner workflow's outputs, `{INNER: OUTER}`. */
  outputs?: Record<string, string>
  worker?: Worker | null
  /** On a `uses: role:ROLE` node: the variant key, or `params.NAME`. */
  variant?: string | null
}

export type Workflow = {
  id: string
  version: number
  status: string
  description: string
  params: Record<string, Param>
  diagram: string
  nodes: Record<string, WorkflowNode>
  edges?: { source: string; target: string; label: string | null }[]
  /** Names the workflow takes from the enclosing context when used as a node. */
  inputs?: string[]
  /** Names it publishes to the enclosing context when used as a node. */
  outputs?: string[]
}

export type WorkflowShow = {
  workflow: Workflow
  outcome?: SaveOutcome
  layer: string
  versions: number[]
  pinned_by: string[]
  stats: { started: number; finished: number; passed: number; failed_attempts: number }
  /** The diagram, with the sub-workflows named by `--expand` drawn as subgraphs. */
  mermaid?: string
  /** Instance paths of every sub-workflow node, for `--expand`. */
  paths?: string[]
  /** Steps that still need a prompt (and, for steps, a done_when check), by node. */
  incomplete_steps?: IncompleteStep[]
}

/** A node whose step is a placeholder: `missing` names the empty fields. */
export type IncompleteStep = { node: string; step: string; missing: string[] }

/** The result of `orca-planner import`: the extracted diagram and, after a save, the step refs. */
export type ImageImportResult = {
  workflow: string
  dry_run: boolean
  reader: string
  mermaid: string
  nodes: { key: string; label: string; kind: 'task' | 'decision' | 'approval' }[]
  edges: { source: string; target: string; label: string | null }[]
  warnings: { code: string; node: string | null; message: string }[]
  steps: string[]
}

/** One answer of `import --no-wait` / `import --result`: still reading, or done with the diagram. A failed read is an error envelope, never a reply. */
export type ImageReadReply = {
  handle: string | null
  status: 'running' | 'done'
  diagram: ImageImportResult | null
  error: { code: string; message: string; next_steps: string[] } | null
}

export type Profile = 'review' | 'research' | 'verify'

export type ToolKind = 'skill' | 'agent' | 'tool'

/** Where an installed skill or agent was found. Twin of the type in server/catalog.ts. */
export type CatalogSource = 'project' | 'user' | 'plugin'
/** An installed Claude Code skill or agent, as GET /api/catalog lists it. Plugin items are named `plugin:name`. */
export type CatalogItem = {
  name: string
  description: string
  source: CatalogSource
  plugin?: string
  /** The SKILL.md or agent file it was read from, on this computer. */
  path?: string
}
export type Catalog = {
  skills: CatalogItem[]
  agents: CatalogItem[]
}
export type OptionalTool = { kind: ToolKind; name: string; use: string; otherwise: string }
export type StepDefinition = {
  id: string
  version: number
  kind: Kind
  description: string
  prompt?: string
  inputs: string[]
  outputs: string[]
  writes?: string[]
  reads_forbidden?: string[]
  requires?: { skills: string[]; agents: string[]; tools?: string[] }
  optional?: OptionalTool[]
  params?: Record<string, { default: string | null; description: string }>
  done_when: string[]
  profile?: Profile | null
  worker?: Worker | null
  implements?: string | null
  variant?: string | null
}

export type SaveOutcome =
  | 'created'
  | 'saved'
  | 'versioned'
  | 'unchanged'
  | 'current'
  | 'valid'
  | 'promoted'

export type StepDefinitionEntry = {
  step: StepDefinition
  layer: string
  versions: number[]
  /** What uses this version: `workflow:ID@V`, with ` (PROJECT)` when it is another project's. */
  pinned_by: string[]
  /** The only workflow that uses the step; null when the step is shared. */
  owner?: string | null
  outcome?: SaveOutcome
  capabilities?: {
    checked: boolean
    missing_skills: string[]
    missing_agents: string[]
    note: string
  }
  /** Fields still empty on a placeholder step: "prompt", "done_when". */
  gaps?: string[]
}

export type TaskEvent = {
  at: string
  kind: string
  node: string | null
  detail: Record<string, string>
}

/** A failed `orca-planner --json` call, or a failure to reach the CLI. */
export type CliError = {
  code: string
  title?: string
  message: string
  metadata?: Record<string, unknown>
  next_steps?: string[]
}

/** A document as text, or a binary file (an image) as base64. */
export type FileEntry = string | { base64: string }

export type RunOptions = {
  /** Documents the command reads; pass `@file:NAME` in args where the path goes. */
  files?: Record<string, FileEntry>
  /** Absolute project folder the command runs for (the engine's `--project`); tasks and plans it creates record it. */
  project?: string
  /** Polling reads: log them only when they fail. */
  quiet?: boolean
}

/** One orca-planner call as the developer log shows it. */
export type CallRecord = {
  id: number
  argv: string[]
  ok: boolean
  ms: number
  at: string
  result?: unknown
  error?: CliError
  write: boolean
  /** Documents sent with the call, by the name `@file:NAME` refers to. */
  files?: Record<string, string>
}
