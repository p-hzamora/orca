/** Feature composition root: the only place that binds the renderer adapters to the planner flows. */
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { ExecuteModels, TargetPrompterPort } from '#shared/planner/planner-ports'
import { insideOrca, listOrcaModels, OrcaAdapter, OrcaStopAdapter } from '../lib/orca'
import { OrcaConfigAdapter } from '../lib/orca-config'
import { readBoundWorkspace } from '../lib/plan-bindings'
import { run } from '../lib/planner-client'
import { executePlan, type ExecuteResult } from './execute-flow'
import type { PlanAgents } from './plan-agents'
import { finishRunningSteps, stopPlanNow, type StopResult } from './stop-flow'

export type PlannerFlows = {
  execute(options: {
    planId: string
    models: ExecuteModels
    saved: PlanAgents
    projects: readonly string[]
    askTargets: TargetPrompterPort['askTargets']
  }): Promise<ExecuteResult>
  finishRunning(planId: string): Promise<void>
  stopNow(planId: string): Promise<StopResult>
  orca: { inside(): Promise<boolean>; models(): Promise<OrcaModels> }
}

async function configFolders(projects: readonly string[]): Promise<readonly string[]> {
  if (projects.length > 0) {
    return projects
  }
  const { projectFolder } = await window.api.planner.settings.get()
  return projectFolder ? [projectFolder] : []
}

export const plannerFlows: PlannerFlows = {
  execute: async ({ planId, models, saved, projects, askTargets }) => {
    const ports = {
      run,
      askTargets,
      boundWorkspace: readBoundWorkspace,
      ...OrcaAdapter,
      closeCoordinators: OrcaStopAdapter.closeCoordinators,
      ...OrcaConfigAdapter
    }
    return executePlan(planId, ports, models, saved, await configFolders(projects))
  },
  finishRunning: (planId) => finishRunningSteps(planId, { run }),
  stopNow: (planId) => stopPlanNow(planId, { run, ...OrcaStopAdapter }),
  orca: { inside: insideOrca, models: listOrcaModels }
}
