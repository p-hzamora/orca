/** Adapter to Orca's own runtime through `window.api.planner.orca` (the main process dispatches workers itself). */
import { translate } from '@/i18n/i18n'
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import type { OrcaOrchestrationPort, OrcaTarget } from '../../../../../shared/planner/planner-ports'

export type OrcaAvailability = { available: boolean; reason?: string }

export class OrcaUnavailable extends Error {
  readonly code = 'orca_unavailable'
  constructor(reason?: string) {
    super(reason ?? 'Orca is not available.')
  }
}

export class OrcaCallFailed extends Error {
  readonly code = 'orca_call_failed'
  readonly cause?: unknown
  constructor(message: string, cause?: unknown) {
    super(message)
    this.cause = cause
  }
}

const NEEDS_COORDINATOR_MARKER = 'planner_needs_coordinator'

function reasonOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes(NEEDS_COORDINATOR_MARKER)
    ? translate(
        'planner.orca.needsCoordinator',
        'Orca runs and workers need a coordinator terminal or agent session, which the Planner page does not have yet. Run the plan from an Orca coordinator terminal.'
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

export function listOrcaModels(): Promise<OrcaModels> {
  return window.api.planner.orca.models().catch((error: unknown) => {
    throw new OrcaCallFailed(reasonOf(error), error)
  })
}

export const OrcaAdapter: OrcaOrchestrationPort = {
  async createRun(objective: string): Promise<string> {
    try {
      const id = await window.api.planner.orca.createRun(objective)
      if (typeof id !== 'string' || id === '') {
        throw new OrcaCallFailed('Orca returned no run id.')
      }
      return id
    } catch (error) {
      throw error instanceof OrcaCallFailed ? error : new OrcaCallFailed(reasonOf(error), error)
    }
  },
  async startCoordinator(prompt: string, target: OrcaTarget, model: string): Promise<void> {
    try {
      await window.api.planner.orca.startCoordinator(prompt, target, model)
    } catch (error) {
      throw new OrcaCallFailed(reasonOf(error), error)
    }
  }
}
