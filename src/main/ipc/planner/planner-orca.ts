/** Orca side of "Execute plan": the model menus and worker dispatch, through the runtime's own RPC methods (no `orca` executable). */
import { ORCHESTRATION_CONTRACT_VERSION } from '../../../shared/orchestration/orchestration-runtime-capabilities'
import type { AgentSessionModelCatalogResult } from '../../../shared/agent-session/agent-session-wire'
import type { OrcaModels } from '../../../shared/planner/planner-channels'
import type { OrcaTarget } from '../../../shared/planner/planner-ports'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { RpcDispatcher } from '../../runtime/rpc/dispatcher'
import { DESKTOP_RPC_CALLER } from '../../runtime/rpc/callers/rpc-caller-identity'
import {
  DEFAULT_LAZY_RPC_METHOD_GROUPS,
  EAGER_RPC_METHODS
} from '../../runtime/rpc/methods/eager-rpc-method-registry'
import { DESKTOP_RENDERER_RUNTIME_CLIENT_CAPABILITIES } from '../runtime-client/desktop-renderer-runtime-capabilities'
import { agentOfModel, workerSpec } from './planner-dispatch'

const PLANNER_COORDINATOR = 'planner-gui'

type RpcOutcome =
  | { ok: true; result: unknown }
  | { ok: false; error: { code?: string; message: string } }

let dispatcher: RpcDispatcher | undefined

function callRuntime(
  runtime: OrcaRuntimeService,
  method: string,
  params: unknown
): Promise<RpcOutcome> {
  dispatcher ??= new RpcDispatcher({
    runtime,
    methods: EAGER_RPC_METHODS,
    lazyGroups: DEFAULT_LAZY_RPC_METHOD_GROUPS
  })
  return dispatcher.dispatch(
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
  ) as Promise<RpcOutcome>
}

async function call<T>(runtime: OrcaRuntimeService, method: string, params: unknown): Promise<T> {
  const outcome = await callRuntime(runtime, method, params)
  if (!outcome.ok) {
    throw new Error(outcome.error.message)
  }
  return outcome.result as T
}

/** Installed agents with the models (and efforts) Orca lists for each, as `orca agent models` does. */
export async function listOrcaModels(runtime: OrcaRuntimeService): Promise<OrcaModels> {
  const { agents: installed } = await call<{ agents: string[] }>(
    runtime,
    'preflight.installedAgents',
    {}
  )
  const agents: OrcaModels['agents'] = []
  for (const id of installed) {
    try {
      const catalog = await call<AgentSessionModelCatalogResult>(
        runtime,
        'agentSession.modelCatalog',
        {
          agent: id,
          waitForListing: true
        }
      )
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

export async function createOrcaRun(
  runtime: OrcaRuntimeService,
  objective: string
): Promise<string> {
  const reply = await call<{ run?: { id?: unknown } }>(runtime, 'orchestration.runCreate', {
    objective,
    from: PLANNER_COORDINATOR
  })
  const id = reply.run?.id
  if (typeof id !== 'string' || id === '') {
    throw new Error('Orca returned no run id.')
  }
  return id
}

export async function startOrcaCoordinator(
  runtime: OrcaRuntimeService,
  models: OrcaModels,
  prompt: string,
  target: OrcaTarget,
  model: string
): Promise<void> {
  const agent = agentOfModel(models, model)
  if (agent === undefined) {
    throw new Error(`Unknown model '${model}': no Orca agent is known for it.`)
  }
  await call(runtime, 'orchestration.workerStart', {
    ...workerSpec(prompt, target, model, agent),
    from: PLANNER_COORDINATOR
  })
}
