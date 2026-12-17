/** Feature composition root: the only place that binds the renderer adapters to the planner flows. */
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import type { ExecuteModels, TargetPrompterPort } from '../../../../../shared/planner/planner-ports'
import { insideOrca, listOrcaModels, OrcaAdapter } from '../lib/orca'
import { OrcaConfigAdapter } from '../lib/orca-config'
import { run } from '../lib/planner-client'
import { executeTask, type ExecuteResult } from './execute-flow'

export type PlannerFlows = {
  execute(options: {
    id: string
    planId: string
    models: ExecuteModels
    askTargets: TargetPrompterPort['askTargets']
  }): Promise<ExecuteResult>
  orca: { inside(): Promise<boolean>; models(): Promise<OrcaModels> }
}

export const plannerFlows: PlannerFlows = {
  execute: ({ id, planId, models, askTargets }) =>
    executeTask(id, { run, askTargets, ...OrcaAdapter, ...OrcaConfigAdapter }, models, planId),
  orca: { inside: insideOrca, models: listOrcaModels }
}
