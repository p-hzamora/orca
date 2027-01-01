import type {
  IncompleteStep,
  StepDefinitionEntry,
  WorkflowShow
} from '#shared/planner/planner-types'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Inspector } from '../inspector'
import type { Draft } from '../model/model'
import type { Route, Routes } from '../model/route'

/** The side panel: the picked node or edge, or the workflow when nothing is picked. */
export function EditorInspector({
  draft,
  selected,
  gaps,
  routes,
  onRoute,
  steps,
  workflows,
  expanded,
  onToggle,
  show,
  onDraft,
  onClose,
  onFillPrompt
}: {
  draft: Draft
  selected: string | null
  gaps: readonly IncompleteStep[]
  routes: Routes
  onRoute: (edgeId: string, route: Route | null) => void
  steps: StepDefinitionEntry[]
  workflows: WorkflowShow[]
  expanded: ReadonlySet<string>
  onToggle: (path: string) => void
  show: WorkflowShow | undefined
  onDraft: (d: Draft) => void
  onClose: () => void
  onFillPrompt: (
    nodeId: string,
    step: string,
    fields: { prompt: string; doneWhen: string[] }
  ) => Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const node = draft.nodes.find((n) => n.id === selected) ?? null
  const edge = draft.edges.find((e) => `${e.source}->${e.target}` === selected) ?? null
  const incomplete = node ? gaps.find((g) => g.node === node.id) : undefined
  const edgeKey = edge ? `${edge.source}->${edge.target}` : null
  return (
    <aside
      aria-label={t('planner.workflows.inspector.label2', 'Inspector')}
      className={cn(
        'max-h-[45vh] shrink-0 overflow-y-auto scrollbar-sleek border-t border-border p-4 @3xl/rail-page:max-h-none @3xl/rail-page:w-80 @3xl/rail-page:border-t-0 @3xl/rail-page:border-l',
        (node ?? edge) && 'bg-card'
      )}
    >
      <Inspector
        draft={draft}
        node={node}
        edge={edge}
        route={edgeKey ? routes[edgeKey] : undefined}
        onRoute={(r) => {
          if (edgeKey) {
            onRoute(edgeKey, r)
          }
        }}
        steps={steps}
        workflows={workflows}
        expanded={!!node && expanded.has(node.id)}
        onToggle={onToggle}
        show={show}
        onDraft={onDraft}
        onClose={onClose}
        incomplete={incomplete}
        onFillPrompt={
          incomplete && node
            ? (fields) => onFillPrompt(node.id, incomplete.step, fields)
            : undefined
        }
      />
    </aside>
  )
}
