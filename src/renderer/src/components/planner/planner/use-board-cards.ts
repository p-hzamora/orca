import { useMemo } from 'react'
import type { Plan } from '../../../../../shared/planner/planner-types'
import {
  cards,
  COLUMNS,
  filterByInstance,
  groupByInstance,
  instances,
  type Card,
  type Column,
  type Instance
} from './board'

export type BoardView = {
  readonly all: readonly Card[]
  readonly byColumn: ReadonlyMap<Column, readonly Card[]>
  readonly instanceList: readonly Instance[]
  readonly groupColumn: (column: Column) => readonly { instance: string; cards: readonly Card[] }[]
}

const EMPTY: readonly Card[] = []

function matches(card: Card, needle: string): boolean {
  return `${card.key} ${card.label}`.toLowerCase().includes(needle)
}

/** The board's cards by column, derived from the plan alone. */
export function useBoardCards(options: {
  plan: Plan | undefined
  instancePath: string | null
  search: string
}): BoardView {
  const { plan, instancePath, search } = options
  return useMemo(() => {
    const everything = plan ? cards(plan) : []
    const instanceList = plan ? instances(plan) : []
    const scope = instancePath !== null && instanceList.some((i) => i.path === instancePath)
    const needle = search.trim().toLowerCase()
    const visible = filterByInstance(everything, scope ? instancePath : null).filter(
      (c) => needle === '' || matches(c, needle)
    )
    const byColumn = new Map<Column, readonly Card[]>(
      COLUMNS.map((c) => [c.id, visible.filter((card) => card.column === c.id)])
    )
    return {
      all: visible,
      byColumn,
      instanceList,
      groupColumn: (column) => groupByInstance(byColumn.get(column) ?? EMPTY)
    }
  }, [plan, instancePath, search])
}
