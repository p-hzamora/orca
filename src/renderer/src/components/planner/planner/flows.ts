/** Feature composition root: the only place that binds the renderer adapters to the planner flows. */
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import type {
  DispatchOutcome,
  ExecuteModels,
  TargetPrompterPort
} from '../../../../../shared/planner/planner-ports'
import type { PlanEvent } from '../../../../../shared/planner/planner-types'
import { insideOrca, listOrcaModels, OrcaAdapter } from '../lib/orca'
import { OrcaConfigAdapter } from '../lib/orca-config'
import { run } from '../lib/planner-client'
import type { PlanSpec } from './edit'
import { editPlan, type EditResult } from './edit-flow'
import { executePlan, type ExecuteResult } from './execute-flow'

export type PlannerFlows = {
  edit(original: PlanSpec, edited: PlanSpec): Promise<EditResult>
  execute(options: {
    id: string
    models: ExecuteModels
    askTargets: TargetPrompterPort['askTargets']
    onOutcome?: (outcome: DispatchOutcome) => void
  }): Promise<ExecuteResult>
  orca: { inside(): Promise<boolean>; models(): Promise<OrcaModels> }
}

async function loadEvents(id: string): Promise<PlanEvent[]> {
  const reply = await run<{ events: PlanEvent[] }>(['plan', 'events', id, '--json'], {
    quiet: true
  })
  return reply.events
}

export const plannerFlows: PlannerFlows = {
  edit: (original, edited) => editPlan(original, edited, { run, loadEvents }),
  execute: ({ id, models, askTargets, onOutcome }) =>
    executePlan(id, { run, onOutcome, askTargets, ...OrcaAdapter, ...OrcaConfigAdapter }, models),
  orca: { inside: insideOrca, models: listOrcaModels }
}
