import { useId } from 'react'
import { DialogError } from '@/components/ui/dialog-parts'
import { ParamFields } from './ParamFields'
import { TakesField } from './TakesField'
import type { TaskWiring } from './use-task-wiring'
import { useWorkflowChoices } from './use-workflow-choices'
import { WorkflowFields } from './WorkflowFields'

/** The workflow, its parameters and the outputs it takes, in the Edit task dialog. */
export function TaskWiringFields({
  wiring,
  disabled,
  invalid
}: {
  wiring: TaskWiring
  disabled: boolean
  invalid: string | undefined
}): React.JSX.Element {
  const ids = useId()
  const { workflow, catalog } = wiring
  const choices = useWorkflowChoices(catalog.list.data?.workflows ?? [], { linked: wiring.inPlan })
  return (
    <>
      <WorkflowFields
        ids={ids}
        catalog={catalog}
        choices={choices}
        workflowId={workflow?.id ?? null}
        version={workflow?.version ?? null}
        disabled={disabled}
        onPick={wiring.pickWorkflow}
      />
      <ParamFields
        params={catalog.chosen?.params ?? {}}
        values={workflow?.params ?? {}}
        disabled={disabled}
        onChange={wiring.setParams}
      />
      {wiring.links ? (
        <TakesField
          links={wiring.links}
          otherTasks={wiring.otherTasks}
          needs={wiring.needs}
          disabled={disabled}
          invalid={invalid}
          onChange={wiring.setLinks}
        />
      ) : null}
      {wiring.error ? <DialogError>{wiring.error.message}</DialogError> : null}
    </>
  )
}
