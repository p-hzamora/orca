import { toYaml } from '../../model/model'
import type { Extraction } from './extract'
import type { GroupPreview } from './group-types'

/** The draft as the Workflow store's YAML. */
export const draftYaml = toYaml

export function toPreview(extraction: Extraction, suggestedId: string): GroupPreview {
  const { workflow, source, subflow } = extraction
  return {
    ok: true,
    movedSteps: workflow.nodes.map((n) => n.id),
    rewiredEdges: source.edges
      .filter((e) => e.source === subflow || e.target === subflow)
      .map((e) => ({ from: e.source, to: e.target })),
    inputs: [...(workflow.inputs ?? [])],
    outputs: [...(workflow.outputs ?? [])],
    suggestedId
  }
}
