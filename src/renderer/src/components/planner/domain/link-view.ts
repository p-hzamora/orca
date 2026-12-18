/** The graph of a plan, drawn from its links; never from the CLI's Mermaid text. Pure, no I/O. */
import type { PlanLinkJson } from '../../../../../shared/planner/planner-types'
import type { LinkMode, PlanLink } from '../../../../../shared/planner/plan-link-mode'

export type LinkViewNode = {
  readonly id: string
  readonly rank: number
  readonly order: number
  readonly x: number
  readonly y: number
}

export type LinkViewEdge = {
  readonly id: string
  readonly from: string
  readonly to: string
  readonly outputs: readonly string[]
  readonly mode: LinkMode
  readonly metadata: Readonly<Record<string, unknown>>
}

export type LinkView = {
  readonly nodes: readonly LinkViewNode[]
  readonly edges: readonly LinkViewEdge[]
}

const COLUMN_WIDTH = 240
const ROW_HEIGHT = 96

export function planLinksFromJson(links: readonly PlanLinkJson[]): PlanLink[] {
  return links.map((link): PlanLink => ({
    fromTask: link.from_task,
    toTask: link.to_task,
    outputs: link.outputs,
    mode: link.mode,
    metadata: link.metadata
  }))
}

/** Longest path from a source; a cycle (refused by the CLI) cannot loop because each task is visited once per path. */
function ranksOf(taskIds: readonly string[], links: readonly PlanLink[]): Map<string, number> {
  const ranks = new Map<string, number>(taskIds.map((id): [string, number] => [id, 0]))
  for (let pass = 0; pass < taskIds.length; pass += 1) {
    let changed = false
    for (const link of links) {
      const from = ranks.get(link.fromTask)
      const to = ranks.get(link.toTask)
      if (from !== undefined && to !== undefined && to < from + 1) {
        ranks.set(link.toTask, from + 1)
        changed = true
      }
    }
    if (!changed) {
      break
    }
  }
  return ranks
}

export function buildLinkView(input: {
  readonly taskIds: readonly string[]
  readonly links: readonly PlanLink[]
}): LinkView {
  const ranks = ranksOf(input.taskIds, input.links)
  const seenInRank = new Map<number, number>()
  const nodes = input.taskIds.map((id, order): LinkViewNode => {
    const rank = ranks.get(id) ?? 0
    const row = seenInRank.get(rank) ?? 0
    seenInRank.set(rank, row + 1)
    return { id, rank, order, x: rank * COLUMN_WIDTH, y: row * ROW_HEIGHT }
  })
  const edges = input.links.map((link): LinkViewEdge => ({
    id: `${link.fromTask}->${link.toTask}`,
    from: link.fromTask,
    to: link.toTask,
    outputs: link.outputs,
    mode: link.mode,
    metadata: link.metadata
  }))
  return { nodes, edges }
}
