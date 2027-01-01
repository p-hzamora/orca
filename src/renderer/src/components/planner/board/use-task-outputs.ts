import { useEffect, useState } from 'react'
import type { Task, WorkflowShow } from '#shared/planner/planner-types'
import { run, toCliError } from '../lib/planner-client'
import { declaredOutputs, directInstances } from './task-links'

async function readTaskOutputs(taskId: string): Promise<string[]> {
  const task = await run<Task>(['task', 'show', taskId])
  const top = task.instances?.['']
  if (!top) {
    return declaredOutputs(task, null)
  }
  const showWorkflow = (ref: string): Promise<WorkflowShow> =>
    run<WorkflowShow>(['workflow', 'show', ref])
  const [shown, children] = await Promise.all([
    showWorkflow(top),
    Promise.all(
      directInstances(task).map(async ([node, ref]): Promise<[string, readonly string[]]> => [
        node,
        (await showWorkflow(ref)).workflow.outputs ?? []
      ])
    )
  ])
  return declaredOutputs(task, { nodes: shown.workflow.nodes, children: new Map(children) })
}

export type TaskOutputs = { outputs?: readonly string[]; error?: string }

/** The outputs a task declares; read once per mount, so key the caller by task. */
export function useTaskOutputs(taskId: string): TaskOutputs {
  const [state, setState] = useState<TaskOutputs>({})
  useEffect(() => {
    let live = true
    readTaskOutputs(taskId).then(
      (outputs) => live && setState({ outputs }),
      (error: unknown) => live && setState({ error: toCliError(error).message })
    )
    return () => {
      live = false
    }
  }, [taskId])
  return state
}
