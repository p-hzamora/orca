/**
 * Fill the prompt of an imported placeholder step from the Inspector (D-008): save a new step
 * version with `step edit`, then repin the node to it with `workflow edit`. The two writes go in
 * that order so the workflow never points at a step version that does not exist.
 */
import { fromStep, toStepYaml } from '../../domain/step-model'
import type {
  RunOptions,
  StepDefinition,
  StepDefinitionEntry
} from '../../../../../../shared/planner/planner-types'
import { toYaml, type Draft } from './model'

export type RunFn = <T>(args: string[], options?: RunOptions) => Promise<T>

export type PromptFields = { prompt: string; doneWhen: string[] }

export async function fillPrompt(
  draft: Draft,
  nodeKey: string,
  step: StepDefinition,
  fields: PromptFields,
  run: RunFn
): Promise<Draft> {
  const filled = {
    ...fromStep(step),
    prompt: fields.prompt,
    doneWhen: step.kind === 'task' ? fields.doneWhen.map((d) => d.trim()).filter(Boolean) : []
  }
  const saved = await run<StepDefinitionEntry>(
    ['step-definition', 'edit', step.id, '--from', '@file:step.yaml', '--user', '--yes'],
    {
      files: { 'step.yaml': toStepYaml(filled, null) }
    }
  )
  const uses = `${step.id}@${saved.step.version}`
  const repinned: Draft = {
    ...draft,
    nodes: draft.nodes.map((n) => (n.id === nodeKey ? { ...n, uses } : n))
  }
  await run(['workflow', 'edit', draft.id, '--from', `@file:${draft.id}.yaml`, '--user', '--yes'], {
    files: { [`${draft.id}.yaml`]: toYaml(repinned) }
  })
  return repinned
}
