/** Orca side of "Execute task": the model menus and worker dispatch, through the runtime's own RPC methods (no `orca` executable). */
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { errorMessage } from '#shared/errors/error-message'
import { ORCHESTRATION_CONTRACT_VERSION } from '#shared/orchestration/orchestration-runtime-capabilities'
import type { AgentSessionModelCatalogResult } from '#shared/agent-session/agent-session-wire'
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { OrcaTarget } from '#shared/planner/planner-ports'
import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '#shared/execution-host/execution-host'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { RpcDispatcher } from '../../runtime/rpc/dispatcher'
import { DESKTOP_RPC_CALLER } from '../../runtime/rpc/callers/rpc-caller-identity'
import {
  DEFAULT_LAZY_RPC_METHOD_GROUPS,
  EAGER_RPC_METHODS
} from '../../runtime/rpc/methods/eager-rpc-method-registry'
import { DESKTOP_RENDERER_RUNTIME_CLIENT_CAPABILITIES } from '../../runtime/client/desktop-renderer-runtime-capabilities'
import { isRecord, isStringList } from '#shared/planner/planner-guards'
import { agentOfModel } from '#shared/planner/model-agent'
import { coordinatorSession } from './planner-dispatch'

function installedAgentIds(reply: unknown): string[] {
  return isRecord(reply) && isStringList(reply.agents) ? reply.agents : []
}

/** Runs and workers belong to a live coordinator terminal or agent session; a desktop call has neither. */
export const NEEDS_COORDINATOR_MARKER = 'planner_needs_coordinator'
/** The workspace a plan is bound to no longer exists. */
const WORKSPACE_MISSING_MARKER = 'planner_workspace_missing'
const NEEDS_COORDINATOR_CODES: ReadonlySet<string> = new Set([
  'stable_pane_required',
  'run_required'
])

let dispatcher: RpcDispatcher | undefined

async function call(
  runtime: OrcaRuntimeService,
  method: string,
  params: unknown
): Promise<unknown> {
  dispatcher ??= new RpcDispatcher({
    runtime,
    methods: EAGER_RPC_METHODS,
    lazyGroups: DEFAULT_LAZY_RPC_METHOD_GROUPS
  })
  const response = await dispatcher.dispatch(
    {
      id: 'planner-ipc',
      authToken: 'planner-ipc',
      orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
      method,
      params
    },
    {
      clientId: 'desktop-renderer',
      caller: DESKTOP_RPC_CALLER,
      clientKind: 'runtime',
      clientCapabilities: DESKTOP_RENDERER_RUNTIME_CLIENT_CAPABILITIES
    }
  )
  if (!response.ok) {
    throw new Error(
      NEEDS_COORDINATOR_CODES.has(response.error.code)
        ? NEEDS_COORDINATOR_MARKER
        : response.error.message
    )
  }
  return response.result
}

type ModelWorkspace = { worktreeId: string; worktreeHostId: string }

function workspaceOf(value: unknown): ModelWorkspace | undefined {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.hostId !== 'string') {
    return undefined
  }
  return value.id === '' || value.hostId === ''
    ? undefined
    : { worktreeId: value.id, worktreeHostId: value.hostId }
}

/** The Orca workspace that scopes model discovery, as the CLI uses the caller's workspace: the planner folder's, else the first one. */
async function modelWorkspace(
  runtime: OrcaRuntimeService,
  projectFolder: string | null
): Promise<ModelWorkspace | undefined> {
  if (projectFolder) {
    try {
      const shown = await call(runtime, 'worktree.show', {
        worktree: `path:${projectFolder}`,
        matchFolderWorkspaces: true
      })
      const found = isRecord(shown) ? workspaceOf(shown.worktree) : undefined
      if (found) {
        return found
      }
    } catch {
      // The folder is not an Orca workspace; use the first one.
    }
  }
  try {
    const listed = await call(runtime, 'worktree.list', {})
    const worktrees = isRecord(listed) && Array.isArray(listed.worktrees) ? listed.worktrees : []
    return worktrees.map(workspaceOf).find((w) => w !== undefined)
  } catch {
    return undefined
  }
}

/** Installed agents with the models (and efforts) Orca lists for each, as `orca agent models` does. */
export async function listOrcaModels(
  runtime: OrcaRuntimeService,
  projectFolder: string | null = null
): Promise<OrcaModels> {
  const installed = installedAgentIds(await call(runtime, 'preflight.installedAgents', {}))
  const workspace = await modelWorkspace(runtime, projectFolder)
  const agents: OrcaModels['agents'] = []
  for (const id of installed) {
    try {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: both catalog RPCs are typed AgentSessionModelCatalogResult by their contract.
      const catalog = (await readCatalog(runtime, id, workspace)) as AgentSessionModelCatalogResult
      if (catalog.origin === 'unknown') {
        continue
      }
      agents.push({
        id,
        models: catalog.models.map((m) => ({
          id: m.id,
          label: m.label,
          efforts: m.efforts.map((e) => e.value)
        }))
      })
    } catch {
      // An agent without model discovery (terminal-only) just has no menu entries.
    }
  }
  return { agents }
}

async function readCatalog(
  runtime: OrcaRuntimeService,
  agent: string,
  workspace: ModelWorkspace | undefined
): Promise<unknown> {
  if (workspace) {
    try {
      return await call(runtime, 'preflight.agentModels', { agent, ...workspace })
    } catch {
      // Not every agent is listed per workspace; use the host catalog.
    }
  }
  return call(runtime, 'agentSession.modelCatalog', { agent, waitForListing: true })
}

function newOperationId(): string {
  return `${Date.now()}-${randomUUID().replaceAll('-', '')}`
}

/** The config takes any repo selector the CLI takes (`id:`, `name:`, `path:`); a session is opened by path. */
async function repoPath(runtime: OrcaRuntimeService, repo: string): Promise<string> {
  if (path.isAbsolute(repo)) {
    return repo
  }
  const found = await runtime.showRepo(repo)
  if (getRepoExecutionHostId(found) !== LOCAL_EXECUTION_HOST_ID) {
    throw new Error(`The planner runs on this computer only, and '${repo}' is on another host.`)
  }
  return found.path
}

/** A bound workspace that is gone is an error: the repository is never used in its place. */
async function coordinatorWorktree(
  runtime: OrcaRuntimeService,
  { workspace, repo }: OrcaTarget
): Promise<string> {
  if (workspace === undefined) {
    return `path:${await repoPath(runtime, repo ?? '')}`
  }
  const selector = path.isAbsolute(workspace) ? `path:${workspace}` : `id:${workspace}`
  try {
    await call(runtime, 'worktree.show', { worktree: selector, matchFolderWorkspaces: true })
  } catch (error) {
    throw new Error(
      errorMessage(error).includes('selector_not_found')
        ? WORKSPACE_MISSING_MARKER
        : errorMessage(error)
    )
  }
  return selector
}

/** Opens an agent terminal on the coordinator model in the plan's workspace, else in the repository's; the coordinator creates its own Run. */
export async function startOrcaCoordinator(
  runtime: OrcaRuntimeService,
  models: OrcaModels,
  prompt: string,
  target: OrcaTarget,
  model: string,
  effort?: string
): Promise<void> {
  const agent = agentOfModel(models, model)
  if (agent === undefined) {
    throw new Error(`Unknown model '${model}': no Orca agent is known for it.`)
  }
  const worktree = await coordinatorWorktree(runtime, target)
  await call(
    runtime,
    'terminal.createAgentSession',
    coordinatorSession(prompt, worktree, { model, effort }, agent, newOperationId())
  )
}
