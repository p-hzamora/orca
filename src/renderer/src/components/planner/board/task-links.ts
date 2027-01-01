/** The outputs one task takes from others of its plan, and the flags that save them. Pure, no I/O. */
import type { Plan, Task, Workflow } from '#shared/planner/planner-types'

export type TakenOutputs = { readonly task: string; readonly outputs: readonly string[] }

export function takenOutputs(plan: Pick<Plan, 'links'>, taskId: string): TakenOutputs[] {
  return plan.links
    .filter((link) => link.to_task === taskId)
    .map((link) => ({ task: link.from_task, outputs: link.outputs }))
}

function takesRefs(links: readonly TakenOutputs[]): string[] {
  return links.flatMap(({ task, outputs }) => outputs.map((output) => `${task}:${output}`))
}

/** `--takes` replaces every link, so links that were not read or not edited (undefined) send nothing. */
export function takesArgs(
  saved: readonly TakenOutputs[] | undefined,
  edited: readonly TakenOutputs[] | undefined
): string[] {
  if (saved === undefined || edited === undefined) {
    return []
  }
  const before = new Set(takesRefs(saved))
  const after = takesRefs(edited)
  if (after.length === before.size && after.every((ref) => before.has(ref))) {
    return []
  }
  return after.length === 0 ? ['--no-takes'] : after.flatMap((ref) => ['--takes', ref])
}

/** The sub-workflows run directly by a task's own workflow, by node: only these publish outputs. */
export function directInstances(task: Pick<Task, 'instances'>): [node: string, ref: string][] {
  return Object.entries(task.instances ?? {}).filter(([path]) => path !== '' && !path.includes('.'))
}

/** What other tasks can take: the top workflow's step outputs, and its sub-workflows' under their outer names. */
export function declaredOutputs(
  task: Pick<Task, 'steps'>,
  composed: {
    readonly nodes: Workflow['nodes']
    readonly children: ReadonlyMap<string, readonly string[]>
  } | null
): string[] {
  const own = Object.entries(task.steps)
    .filter(([key, step]) => !step.spec.split_from && (composed === null || key in composed.nodes))
    .flatMap(([, step]) => step.spec.outputs)
  const published = [...(composed?.children ?? [])].flatMap(([node, outputs]) =>
    outputs.map((name) => composed?.nodes[node]?.outputs?.[name] ?? name)
  )
  return [...new Set([...own, ...published])]
}
