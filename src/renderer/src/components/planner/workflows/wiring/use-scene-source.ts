import { useReactFlow, type Node } from '@xyflow/react'
import { useEffect } from 'react'
import { useAlign } from '../align'
import type { FloatingFlowEdge } from '../FloatingEdge'
import type { Scene, SceneNode } from '../share'
import type { StepNodeData } from '../StepNode'
import type { GroupNodeData, PortNodeData } from '../SubflowNode'
import type { TerminalNodeData } from '../TerminalNode'

export type SceneReader = () => Scene
export type SetSceneReader = (reader: SceneReader | null) => void

function sceneNode(n: Node, depth: number, box: SceneNode['box']): SceneNode | null {
  if (n.type === 'step') {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: step nodes carry StepNodeData.
    const d = n.data as StepNodeData
    const badges = [d.profile, d.decider].filter((b): b is NonNullable<typeof b> => !!b)
    return { id: n.id, kind: d.kind, box, label: d.label, uses: d.uses, badges, depth }
  }
  if (n.type === 'group') {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: group nodes carry GroupNodeData.
    const d = n.data as GroupNodeData
    return { id: n.id, kind: 'group', box, label: d.label, uses: d.uses, depth }
  }
  if (n.type === 'port') {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: port nodes carry PortNodeData.
    const side = (n.data as PortNodeData).side
    return { id: n.id, kind: 'port', box, label: side === 'in' ? 'ENTRY' : 'EXIT', depth }
  }
  if (n.type === 'terminal') {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: terminal nodes carry TerminalNodeData.
    const label = (n.data as TerminalNodeData).label.toUpperCase()
    return { id: n.id, kind: 'terminal', box, label, depth }
  }
  return null
}

/** Lets Share read the picture as drawn: every node where it stands on the canvas and every line. Call inside the flow and align providers. */
export function useSceneSource(
  setReader: SetSceneReader | undefined,
  edges: FloatingFlowEdge[]
): void {
  const flow = useReactFlow()
  const align = useAlign()
  useEffect(() => {
    if (!setReader) {
      return undefined
    }
    const depthOf = (id: string | undefined): number =>
      id ? depthOf(flow.getNode(id)?.parentId) + 1 : 0
    setReader((): Scene => {
      const nodes: SceneNode[] = []
      for (const n of flow.getNodes()) {
        const at = flow.getInternalNode(n.id)?.internals.positionAbsolute ?? n.position
        const box = {
          x: at.x,
          y: at.y,
          width: n.measured?.width ?? n.width ?? 0,
          height: n.measured?.height ?? n.height ?? 0
        }
        const made = sceneNode(n, depthOf(n.parentId), box)
        if (made) {
          nodes.push(made)
        }
      }
      const lines = align.lines()
      return {
        nodes,
        edges: edges.flatMap((e) => {
          const points = lines.get(e.id)
          return points && e.data
            ? [{ id: e.id, points, label: e.data.label, tone: e.data.tone, back: e.data.back }]
            : []
        })
      }
    })
    return () => setReader(null)
  }, [setReader, flow, align, edges])
}
