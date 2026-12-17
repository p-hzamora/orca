import type { StepDefinitionEntry } from '../../../../../../shared/planner/planner-types'
import type { PageFlowNode } from '../page/PageNode'
import { shownRef } from '../../domain/step-ref'
import { fixed, type FlowNode } from './canvas-places'
import { decider, END, START, stepOf, type Draft, type Point } from './model'
import type { GroupLayout } from './subflow-group'
import type { TerminalFlowNode } from './canvas-types'

type NodeArgs = {
  draft: Draft
  steps: StepDefinitionEntry[]
  positions: Record<string, Point>
  selected: string | null
  flagged: Set<string>
  measured: Record<string, { width?: number; height?: number }>
  terminalAt: Partial<Record<string, Point>>
  groups: Record<string, GroupLayout>
  onToggle: (path: string) => void
  outline: { sheet: Box4; frame: Box4 } | null
  vertical: boolean
  picked: string | null
  group: Set<string>
}
type Box4 = { x: number; y: number; width: number; height: number }

/** Every node the canvas draws: the page, the workflow's nodes with their expanded frames, then Start and End. */
export function buildNodes(a: NodeArgs): FlowNode[] {
  const { draft, steps, positions, selected, flagged, measured, terminalAt, groups } = a
  const { onToggle, outline, vertical, picked, group } = a
  const inGroup = (id: string): boolean => group.size > 1 && group.has(id)
  const profileOf = (n: { uses: string; variant?: string | null }) =>
    stepOf(n, steps, draft.params)?.step.profile
  const shownUses = (n: { uses: string; variant?: string | null }) =>
    n.variant ? `${n.uses} · ${n.variant}` : shownRef(n.uses, steps)
  return [
    // The page goes first, so it lies behind everything else.
    ...(outline
      ? (['sheet', 'frame'] as const).map((part): PageFlowNode => ({
          id: `__page-${part}`,
          type: 'page',
          position: { x: outline[part].x, y: outline[part].y },
          width: outline[part].width,
          height: outline[part].height,
          // Handed back like every node's, or React Flow measures it again on each render.
          measured: measured[`__page-${part}`],
          zIndex: -1,
          ...fixed,
          focusable: false,
          data: { part }
        }))
      : []),
    ...draft.nodes.flatMap((n): FlowNode[] => {
      const common = {
        id: n.id,
        position: positions[n.id] ?? { x: 0, y: 0 },
        selected: n.id === selected || inGroup(n.id),
        measured: measured[n.id]
      }
      const group = groups[n.id]
      if (!group) {
        return [
          {
            ...common,
            type: 'step',
            data: {
              label: n.label,
              uses: shownUses(n),
              kind: n.kind,
              problem: flagged.has(n.id),
              profile: profileOf(n),
              decider: n.kind === 'decision' ? decider(n) : undefined,
              onToggle: n.kind === 'workflow' ? () => onToggle(n.id) : undefined
            }
          }
        ]
      }
      // Expanded: the frame, then what the CLI drew inside it (children after their parent).
      return [
        {
          ...common,
          type: 'group',
          width: group.size.width,
          height: group.size.height,
          data: {
            label: n.label,
            uses: n.uses,
            path: n.id,
            problem: flagged.has(n.id),
            onToggle: () => onToggle(n.id)
          }
        },
        ...group.children.map((c): FlowNode => {
          // Above the frame they sit in, however deep (and when the frame is selected).
          const zIndex = (selected === n.id ? 1000 : 0) + c.parent.split('.').length + 1
          // Inner nodes and frames can be moved (kept by instance path); ports stay put.
          const base = {
            ...fixed,
            draggable: c.type !== 'port',
            id: c.id,
            parentId: c.parent,
            position: c.position,
            measured: measured[c.id],
            zIndex
          }
          if (c.type === 'port') {
            return { ...base, type: 'port', data: { side: c.side, vertical } }
          }
          if (c.type === 'group') {
            return {
              ...base,
              type: 'group',
              width: c.size.width,
              height: c.size.height,
              data: {
                label: c.item.label,
                uses: c.item.uses,
                path: c.id,
                problem: false,
                inner: true,
                onToggle: () => onToggle(c.id)
              }
            }
          }
          const { item } = c
          return {
            ...base,
            type: 'step',
            data: {
              label: item.label,
              uses: shownUses(item),
              kind: item.kind,
              problem: false,
              inner: true,
              profile: profileOf(item),
              onToggle: item.kind === 'workflow' ? () => onToggle(c.id) : undefined
            }
          }
        })
      ]
    }),
    ...(START in terminalAt
      ? ([START, END] as const).map((id): TerminalFlowNode => ({
          id,
          type: 'terminal',
          position: terminalAt[id] ?? { x: 0, y: 0 },
          measured: measured[id],
          draggable: true,
          selectable: true,
          selected: picked === id,
          deletable: false,
          connectable: false,
          data: { label: id === START ? 'Start' : 'End', vertical }
        }))
      : [])
  ]
}
