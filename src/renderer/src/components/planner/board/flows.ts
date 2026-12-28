/** Feature composition root: the only place that binds the renderer adapters to the planner flows. */
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { ExecuteModels, TargetPrompterPort } from '#shared/planner/planner-ports'
import { insideOrca, listOrcaModels, OrcaAdapter } from '../lib/orca'
import { OrcaConfigAdapter } from '../lib/orca-config'
import { run } from '../lib/planner-client'
import { executePlan, type ExecuteResult } from './execute-flow'
import type { PlanAgents } from './plan-agents'

export type PlannerFlows = {
  execute(options: {
    planId: string
    models: ExecuteModels
    saved: PlanAgents
    askTargets: TargetPrompterPort['askTargets']
  }): Promise<ExecuteResult>
  orca: { inside(): Promise<boolean>; models(): Promise<OrcaModels> }
}

export const plannerFlows: PlannerFlows = {
  execute: ({ planId, models, saved, askTargets }) =>
    executePlan(planId, { run, askTargets, ...OrcaAdapter, ...OrcaConfigAdapter }, models, saved),
  orca: { inside: insideOrca, models: listOrcaModels }
}
