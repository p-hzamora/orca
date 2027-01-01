import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { CliError, Plan, Task } from '#shared/planner/planner-types'
import { neededInputs } from '../domain/startable'
import { useCli } from '../lib/use-cli'
import { savedWorkflow, workflowArgs, type WorkflowDraft } from './edit-task-flow'
import { takenOutputs, takesArgs, type TakenOutputs } from './task-links'
import { useWorkflowCatalog, type WorkflowCatalog } from './use-workflow-catalog'

export type TaskWiring = {
  /** The workflow shown: the picked one, else the task's own; null while unread or without one. */
  workflow: WorkflowDraft | null
  catalog: WorkflowCatalog
  /** Inputs the chosen workflow gets only from other tasks. */
  needs: readonly string[]
  /** Undefined while unread, or for a task outside any plan. */
  links: readonly TakenOutputs[] | undefined
  /** Tasks of the plan that this one does not take from yet. */
  otherTasks: readonly string[]
  inPlan: boolean
  error: CliError | undefined
  /** True while the picked version is being read, when its parameters are unknown. */
  reading: boolean
  pickWorkflow: (id: string | null, version: number | null) => void
  setParams: (params: Record<string, string>) => void
  setLinks: (links: readonly TakenOutputs[]) => void
  /** Why the draft cannot be sent yet. */
  problem: () => string | undefined
  /** The `task edit` flags for what changed; empty when nothing did. */
  args: () => string[]
}

/** The workflow, parameters and incoming links being edited. Nothing is sent for a part left alone. */
export function useTaskWiring(task: Pick<Task, 'id' | 'plan_id'>, onEdit: () => void): TaskWiring {
  const t = useTranslate()
  const detail = useCli<Task>(['task', 'show', task.id])
  const plan = useCli<Plan>(task.plan_id === null ? null : ['plan', 'show', task.plan_id])
  const [picked, setPicked] = useState<WorkflowDraft | null>(null)
  const [edited, setEdited] = useState<readonly TakenOutputs[]>()

  const saved = detail.data ? savedWorkflow(detail.data) : null
  const workflow = picked ?? saved
  const catalog = useWorkflowCatalog({
    // '' matches no workflow; null would show the one a new task starts with.
    workflowId: workflow?.id ?? '',
    version: workflow?.version ?? null
  })
  const savedLinks = plan.data ? takenOutputs(plan.data, task.id) : undefined
  const links = edited ?? savedLinks

  return {
    workflow,
    catalog,
    needs: catalog.chosen ? neededInputs(catalog.chosen) : [],
    links,
    otherTasks: (plan.data?.order ?? []).filter(
      (id) => id !== task.id && !links?.some((link) => link.task === id)
    ),
    inPlan: task.plan_id !== null,
    error: detail.error ?? plan.error ?? catalog.list.error,
    reading: picked !== null && catalog.versionLoading,
    pickWorkflow: (id, version) => {
      onEdit()
      const latest = catalog.list.data?.workflows.find((w) => w.workflow.id === id)?.workflow
      const next = version ?? latest?.version
      setPicked(
        id === null || next === undefined
          ? null
          : { id, version: next, params: id === workflow?.id ? workflow.params : {} }
      )
    },
    setParams: (params) => {
      onEdit()
      if (workflow) {
        setPicked({ ...workflow, params })
      }
    },
    setLinks: (next) => {
      onEdit()
      setEdited(next)
    },
    problem: () => {
      const empty = edited?.find((link) => link.outputs.length === 0)
      return empty
        ? t(
            'planner.board.takesNoOutput',
            'Choose at least one output of {{value0}}, or remove it.',
            { value0: empty.task }
          )
        : undefined
    },
    args: () => [
      ...(picked ? workflowArgs(saved, picked, catalog.chosen) : []),
      ...takesArgs(savedLinks, edited)
    ]
  }
}
