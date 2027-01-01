/** Adapter to Orca's own runtime through `window.api.planner.orca` (the main process dispatches workers itself). */
import { errorMessage } from '#shared/errors/error-message'
import { translate } from '@/i18n/i18n'
import type { OrcaModels } from '#shared/planner/planner-channels'
import type {
  CoordinatorClose,
  OrcaOrchestrationPort,
  OrcaStopPort,
  OrcaTarget,
  WorkerStop
} from '#shared/planner/planner-ports'

export type OrcaAvailability = { available: boolean; reason?: string }

export class OrcaCallFailed extends Error {
  readonly code = 'orca_call_failed'
  readonly cause?: unknown
  constructor(message: string, cause?: unknown) {
    super(message)
    this.cause = cause
  }
}

const NEEDS_COORDINATOR_MARKER = 'planner_needs_coordinator'
const WORKSPACE_MISSING_MARKER = 'planner_workspace_missing'

function reasonOf(error: unknown): string {
  const message = errorMessage(error)
  if (message.includes(WORKSPACE_MISSING_MARKER)) {
    return translate(
      'planner.orca.workspaceMissing',
      'The workspace of this plan no longer exists. Choose another one in the plan header, or None.'
    )
  }
  return message.includes(NEEDS_COORDINATOR_MARKER)
    ? translate(
        'planner.orca.needsCoordinator',
        'Orca runs and workers need a coordinator terminal or agent session, which the Planner page does not have yet. Run the task from an Orca coordinator terminal.'
      )
    : message
}

/** Inside the Orca app the runtime is always reachable. */
export function orcaAvailability(): Promise<OrcaAvailability> {
  return Promise.resolve({ available: true })
}

export async function insideOrca(): Promise<boolean> {
  return (await orcaAvailability()).available
}

export function listOrcaModels(project?: string): Promise<OrcaModels> {
  return window.api.planner.orca.models(project).catch((error: unknown) => {
    throw new OrcaCallFailed(reasonOf(error), error)
  })
}

export const OrcaStopAdapter: OrcaStopPort = {
  async stopWorkers(dispatchIds: readonly string[]): Promise<WorkerStop[]> {
    try {
      return await window.api.planner.orca.stopWorkers(dispatchIds)
    } catch (error) {
      throw new OrcaCallFailed(reasonOf(error), error)
    }
  },
  async coordinatorOpen(planId: string): Promise<boolean> {
    try {
      return await window.api.planner.orca.coordinatorOpen(planId)
    } catch (error) {
      throw new OrcaCallFailed(reasonOf(error), error)
    }
  },
  async closeCoordinators(planId: string): Promise<CoordinatorClose> {
    try {
      return await window.api.planner.orca.closeCoordinators(planId)
    } catch (error) {
      throw new OrcaCallFailed(reasonOf(error), error)
    }
  }
}

export const OrcaAdapter: OrcaOrchestrationPort = {
  async startCoordinator(
    prompt: string,
    target: OrcaTarget,
    model: string,
    effort?: string
  ): Promise<void> {
    try {
      await window.api.planner.orca.startCoordinator(prompt, target, model, effort)
    } catch (error) {
      throw new OrcaCallFailed(reasonOf(error), error)
    }
  }
}
