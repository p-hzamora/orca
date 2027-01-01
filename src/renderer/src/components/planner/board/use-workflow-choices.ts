import { useTranslate } from '@/i18n/use-translate'
import type { WorkflowShow } from '#shared/planner/planner-types'
import type { SelectChoice } from '../agents/OptionSelect'
import { neededInputs, startsAlone } from '../domain/startable'
import { workflowsNesting } from '../domain/step-users'

function firstOf(names: readonly string[]): string {
  return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0]
}

/**
 * The workflows a task can use; one that only runs inside another is disabled and says so.
 * With `linked` the task can take its inputs from other tasks, so none is disabled.
 */
export function useWorkflowChoices(
  workflows: readonly WorkflowShow[],
  { linked = false }: { linked?: boolean } = {}
): SelectChoice[] {
  const t = useTranslate()
  return workflows.map(({ workflow, pinned_by }) => {
    const choice = { value: workflow.id, label: workflow.id }
    if (startsAlone(workflow)) {
      return choice
    }
    const needs = t('planner.new.needsInputs', 'Needs {{value0}}', {
      value0: firstOf(neededInputs(workflow))
    })
    if (linked) {
      return { ...choice, detail: needs }
    }
    const outer = workflowsNesting(pinned_by).map(({ name }) => name)
    return {
      ...choice,
      disabled: true,
      detail:
        outer.length > 0
          ? t('planner.new.onlyInside', 'Only inside {{value0}}', { value0: firstOf(outer) })
          : needs
    }
  })
}
