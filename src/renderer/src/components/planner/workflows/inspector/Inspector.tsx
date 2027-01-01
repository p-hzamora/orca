import type { Route } from '../model/route'
import type {
  IncompleteStep,
  StepDefinitionEntry,
  WorkflowShow
} from '#shared/planner/planner-types'
import { interfaceNames, type Draft, type DraftEdge, type DraftNode } from '../model/model'
import { RouteEditor } from './RouteEditor'
import { NodeInspector } from './NodeInspector'
import { EdgeInspector } from './EdgeInspector'
import { WorkflowInfo } from './WorkflowInfo'

export type InspectorProps = {
  draft: Draft
  node: DraftNode | null
  edge: DraftEdge | null
  steps: StepDefinitionEntry[]
  workflows?: WorkflowShow[]
  expanded?: boolean
  onToggle?: (path: string) => void
  show: WorkflowShow | undefined
  onDraft: (d: Draft) => void
  onClose: () => void
  onEditStep?: (stepRef: string) => void
  onOpenWorkflow?: (id: string, version: number) => void
  route?: Route
  onRoute?: (route: Route | null) => void
  incomplete?: IncompleteStep
  onFillPrompt?: (fields: { prompt: string; doneWhen: string[] }) => Promise<void>
}

export function Inspector(props: InspectorProps): React.JSX.Element {
  const { draft, node, edge, steps, workflows = [], show, onDraft, onClose } = props
  if (edge) {
    return (
      <EdgeInspector draft={draft} edge={edge} onDraft={onDraft} onClose={onClose}>
        {props.onRoute ? <RouteEditor route={props.route} onRoute={props.onRoute} /> : null}
      </EdgeInspector>
    )
  }
  if (!node) {
    return (
      <WorkflowInfo
        draft={draft}
        show={show}
        names={interfaceNames(draft, steps, workflows)}
        onDraft={onDraft}
        onOpenWorkflow={props.onOpenWorkflow}
      />
    )
  }
  return <NodeInspector {...props} node={node} workflows={workflows} />
}
