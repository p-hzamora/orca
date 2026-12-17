/** Feature composition root: the only place that binds the renderer adapters to the planner flows. */
import type { OrcaModels } from '../../../../../shared/planner/planner-channels'
import type { ExecuteModels, TargetPrompterPort } from '../../../../../shared/planner/planner-ports'
import type { TaskEvent } from '../../../../../shared/planner/planner-types'
import { insideOrca, listOrcaModels, OrcaAdapter } from '../lib/orca'
import { OrcaConfigAdapter } from '../lib/orca-config'
import { run } from '../lib/planner-client'
import type { TaskSpec } from './edit'
import { editTask, type EditResult } from './edit-flow'
import { executeTask, type ExecuteResult } from './execute-flow'

export type PlannerFlows = {
  edit(original: TaskSpec, edited: TaskSpec): Promise<EditResult>
  execute(options: {
    id: string
    planId: string
    models: ExecuteModels
    askTargets: TargetPrompterPort['askTargets']
  }): Promise<ExecuteResult>
  orca: { inside(): Promise<boolean>; models(): Promise<OrcaModels> }
}

async function loadEvents(id: string): Promise<TaskEvent[]> {
  const reply = await run<{ events: TaskEvent[] }>(['task', 'events', id, '--json'], {
    quiet: true
  })
  return reply.events
}

export const plannerFlows: PlannerFlows = {
  edit: (original, edited) => editTask(original, edited, { run, loadEvents }),
  execute: ({ id, planId, models, askTargets }) =>
    executeTask(id, { run, askTargets, ...OrcaAdapter, ...OrcaConfigAdapter }, models, planId),
  orca: { inside: insideOrca, models: listOrcaModels }
}
