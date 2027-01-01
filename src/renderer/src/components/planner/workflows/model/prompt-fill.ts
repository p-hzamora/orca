/**
 * Fill the prompt of an imported placeholder step from the Inspector (D-008): save the step, then
 * the workflow. The writes go in that order so the workflow never points at a step version that
 * does not exist: a step from another store comes back as a new version.
 */
import { fromStep, toStepYaml } from '../../domain/step-model'
import type { RunOptions, StepDefinition, StepDefinitionEntry } from '#shared/planner/planner-types'
import { toYaml, type Draft } from './model'

export type RunFn = <T>(args: string[], options?: RunOptions) => Promise<T>

export type PromptFields = { prompt: string; doneWhen: string[] }

export async function fillPrompt(
  { draft, version }: { draft: Draft; version: number | undefined },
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
    [
      'step-definition',
      'edit',
      `${step.id}@${step.version}`,
      '--from',
      '@file:step.yaml',
      '--user',
      '--yes'
    ],
    { files: { 'step.yaml': toStepYaml(filled, null) } }
  )
  const uses = `${step.id}@${saved.step.version}`
  const repinned: Draft = {
    ...draft,
    nodes: draft.nodes.map((n) => (n.id === nodeKey ? { ...n, uses } : n))
  }
  const ref = version === undefined ? draft.id : `${draft.id}@${version}`
  await run(['workflow', 'edit', ref, '--from', `@file:${draft.id}.yaml`, '--user', '--yes'], {
    files: { [`${draft.id}.yaml`]: toYaml(repinned) }
  })
  return repinned
}
