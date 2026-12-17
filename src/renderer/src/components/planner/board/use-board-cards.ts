import { useMemo } from 'react'
import type { Task } from '../../../../../shared/planner/planner-types'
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

/** The board's cards by column, derived from the task alone. */
export function useBoardCards(options: {
  task: Task | undefined
  instancePath: string | null
  search: string
}): BoardView {
  const { task, instancePath, search } = options
  return useMemo(() => {
    const everything = task ? cards(task) : []
    const instanceList = task ? instances(task) : []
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
  }, [task, instancePath, search])
}
