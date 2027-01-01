import { WorkflowStepSheet } from '../steps'
import { WorkflowsPage } from '../workflows'

export default function WorkflowsPanel(): React.JSX.Element {
  return (
    <WorkflowsPage
      renderStepEditor={(step) => <WorkflowStepSheet key={step.stepRef} {...step} />}
    />
  )
}
