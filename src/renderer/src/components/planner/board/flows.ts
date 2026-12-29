/** Feature composition root: the only place that binds the renderer adapters to the planner flows. */
import type { OrcaModels } from '#shared/planner/planner-channels'
import type { ExecuteModels, TargetPrompterPort } from '#shared/planner/planner-ports'
import { insideOrca, listOrcaModels, OrcaAdapter } from '../lib/orca'
import { OrcaConfigAdapter } from '../lib/orca-config'
import { readBoundWorkspace } from '../lib/plan-bindings'
import { run } from '../lib/planner-client'
import { executePlan, type ExecuteResult } from './execute-flow'
import type { PlanAgents } from './plan-agents'

export type PlannerFlows = {
  execute(options: {
    planId: string
    models: ExecuteModels
    saved: PlanAgents
    projects: readonly string[]
    askTargets: TargetPrompterPort['askTargets']
  }): Promise<ExecuteResult>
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
      ...OrcaConfigAdapter
    }
    return executePlan(planId, ports, models, saved, await configFolders(projects))
  },
  orca: { inside: insideOrca, models: listOrcaModels }
}
