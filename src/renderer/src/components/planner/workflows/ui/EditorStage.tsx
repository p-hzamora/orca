import { ReactFlowProvider } from '@xyflow/react'
import type { StepDefinitionEntry } from '#shared/planner/planner-types'
import { removeElements } from '../model/model'
import type { useCanvasLayout } from '../model/use-canvas-layout'
import type { useCanvasView } from '../model/use-canvas-view'
import type { useDraftEdits } from '../model/use-draft-edits'
import type { EditorDoc } from '../model/use-editor-doc'
import type { Issue } from '../model/workflow-actions'
import type { EditorExtras } from '../wiring/use-editor-extras'
import { CanvasToolbar } from './CanvasToolbar'
import { DraftYaml, EditorPlaceholder } from './editor-stand-ins'
import { FlowCanvas } from './FlowCanvas'
import { ProblemsPanel } from './ProblemsPanel'

/** The middle of the editor: the drawing or its YAML, under the problems found. */
export function EditorStage({
  boxRef,
  issues,
  onHideIssues,
  loadError,
  ready,
  yaml,
  doc,
  view,
  layout,
  edits,
  extras,
  steps,
  selected,
  onSelect,
  onFit,
  onPress
}: {
  boxRef: React.Ref<HTMLDivElement>
  /** Null while there are none to show. */
  issues: Issue[] | null
  onHideIssues: () => void
  loadError: string | undefined
  ready: boolean
  yaml: boolean
  doc: EditorDoc
  view: ReturnType<typeof useCanvasView>
  layout: ReturnType<typeof useCanvasLayout>
  edits: Omit<ReturnType<typeof useDraftEdits>, 'changeTarget'>
  extras: EditorExtras
  steps: StepDefinitionEntry[]
  selected: string | null
  onSelect: (id: string | null) => void
  onFit: (fit: number | null) => void
  onPress: () => void
}): React.JSX.Element {
  const { draft } = doc
  const flagged = new Set((doc.issues ?? []).map((i) => i.node).filter((n): n is string => !!n))
  return (
    <div ref={boxRef} className="relative min-h-80 min-w-0 flex-1">
      {issues && issues.length > 0 ? (
        <ProblemsPanel issues={issues} onSelect={onSelect} onHide={onHideIssues} />
      ) : null}
      {!draft || !ready ? (
        <EditorPlaceholder loadError={loadError} />
      ) : yaml ? (
        <DraftYaml draft={draft} />
      ) : (
        <ReactFlowProvider>
          <FlowCanvas
            draft={draft}
            steps={steps}
            direction={view.direction}
            positions={doc.positions}
            selected={selected}
            flagged={flagged}
            onDraft={edits.edit}
            onPositions={doc.setPositions}
            onSelect={onSelect}
            onRemove={(nodes, edges) => {
              edits.edit(removeElements(draft, nodes, edges))
              onSelect(null)
            }}
            onBeforeMove={() => doc.history.remember(false)}
            onDropStep={edits.addStep}
            onSizes={layout.measured}
            routes={doc.routes}
            onRoute={edits.route}
            onBeforeRoute={edits.beforeRoute}
            groups={layout.groups}
            onToggle={layout.toggleGroup}
            page={view.target === 'screen' ? null : view.page}
            terminalText={view.terminalText}
            onFit={onFit}
            onPress={onPress}
            selecting={view.selecting}
            tools={
              <CanvasToolbar view={view} history={doc.history} edits={edits} group={extras.group} />
            }
            extras={{
              setScene: extras.share.setScene,
              onPicks: extras.group.setPicks,
              onGroupMenu: extras.group.openMenu
            }}
          />
        </ReactFlowProvider>
      )}
    </div>
  )
}
