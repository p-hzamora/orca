import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction
} from 'react'
import { toastError } from '../../lib/toasts'
import { toCliError } from '../../lib/planner-client'
import { defaultSize, type Box, type Size, type TerminalText } from './layout'
import type { Direction, Draft, Point } from './model'
import { pageLayout, type PageResult } from '../page/fold'
import type { PageSpec } from '../page/page'
import { makeRoom } from './room'
import type { Routes } from './route'
import { loadExpansion, rebase, refsToLoad, toggle, workflowRef, type Expansion } from './subflow'
import { buildGroup, type GroupLayout } from './subflow-group'

const NO_NODES: Draft['nodes'] = []

/** The positions kept for nodes inside expanded sub-workflows: their keys are instance paths. */
export const innerOf = (p: Record<string, Point>): Record<string, Point> =>
  Object.fromEntries(Object.entries(p).filter(([k]) => k.includes('.')))

type Pending = {
  path: string
  top: Record<string, Box>
  level: Record<string, Box> | null
  innerDone: boolean
}

export function groupsFor(
  expansions: Record<string, Expansion>,
  open: Set<string>,
  nodes: Draft['nodes'],
  dir: Direction,
  maxLen: number | null,
  moved: Record<string, Point>,
  text: TerminalText
): Record<string, GroupLayout> {
  const out: Record<string, GroupLayout> = {}
  for (const n of nodes) {
    const ref = workflowRef(n.uses)
    const exp = ref && open.has(n.id) ? expansions[ref] : undefined
    if (exp) {
      out[n.id] = buildGroup(rebase(exp, n.id), n.id, open, dir, { maxLen, moved, text })
    }
  }
  return out
}

function levelBoxes(gs: Record<string, GroupLayout>, path: string): Record<string, Box> {
  const top = gs[path.split('.')[0]]
  if (!top) {
    return {}
  }
  return Object.fromEntries(
    top.children
      .filter((c) => c.parent === path && !c.id.includes('::'))
      .map((c) => [
        c.id,
        {
          ...c.position,
          ...(c.type === 'group'
            ? c.size
            : c.type === 'node'
              ? defaultSize(c.item.kind)
              : { width: 56, height: 22 })
        }
      ])
  )
}

type Args = {
  draft: Draft | null
  positions: Record<string, Point>
  setPositions: Dispatch<SetStateAction<Record<string, Point>>>
  setRoutes: Dispatch<SetStateAction<Routes>>
  foldLen: number | null
  setFoldLen: (n: number | null) => void
  expanded: Set<string>
  setExpanded: Dispatch<SetStateAction<Set<string>>>
  direction: Direction
  terminalText: TerminalText
  page: PageSpec | null
  remember: (coalesce?: boolean) => void
  /** The workflow whose first node measurement triggers the one automatic layout. */
  unmeasuredId: string | null
}

/** Sub-workflow expansion, automatic layout and the room an expanding group makes. */
export function useCanvasLayout(a: Args) {
  const { draft, positions, setPositions, expanded, setExpanded, direction, terminalText } = a
  const [expansions, setExpansions] = useState<Record<string, Expansion>>({})
  const pending = useRef<Pending | null>(null)
  const sizes = useRef<Record<string, Size>>({})
  const unmeasured = useRef(a.unmeasuredId)
  const nodes = draft?.nodes ?? NO_NODES

  const innerKey = JSON.stringify(innerOf(positions))
  const groups = useMemo(
    () =>
      groupsFor(
        expansions,
        expanded,
        nodes,
        direction,
        a.foldLen,
        JSON.parse(innerKey),
        terminalText
      ),
    [expansions, expanded, nodes, direction, a.foldLen, innerKey, terminalText]
  )
  const wanted = draft ? refsToLoad(expanded, draft.nodes).filter((r) => !expansions[r]) : []
  const wantedKey = wanted.join(' ')

  const sizesNow = (gs: Record<string, GroupLayout> = groups): Record<string, Size> => {
    const all = { ...sizes.current }
    for (const [id, g] of Object.entries(gs)) {
      all[id] = g.size
    }
    return all
  }
  const topBoxes = (gs: Record<string, GroupLayout>): Record<string, Box> => {
    const all = sizesNow(gs)
    return Object.fromEntries(
      nodes
        .filter((n) => positions[n.id])
        .map((n) => [n.id, { ...positions[n.id], ...(all[n.id] ?? defaultSize(n.kind)) }])
    )
  }

  const dropFailed = useEffectEvent((ref: string, error: unknown) => {
    pending.current = null
    setExpanded(
      (open) =>
        new Set(
          [...open].filter(
            (p) => !nodes.some((n) => n.id === p.split('.')[0] && workflowRef(n.uses) === ref)
          )
        )
    )
    toastError(toCliError(error))
  })
  useEffect(() => {
    for (const ref of wantedKey ? wantedKey.split(' ') : []) {
      loadExpansion(ref).then(
        (exp) => setExpansions((all) => ({ ...all, [ref]: exp })),
        (error: unknown) => dropFailed(ref, error)
      )
    }
  }, [wantedKey])

  const settle = useEffectEvent(() => {
    const p = pending.current
    if (!p || !draft || wanted.length) {
      return
    }
    const parent = p.path.includes('.') ? p.path.slice(0, p.path.lastIndexOf('.')) : null
    if (!p.innerDone) {
      p.innerDone = true
      if (parent && p.level) {
        const after = levelBoxes(groups, parent)[p.path]
        const before = p.level[p.path]
        if (after && before && (after.width !== before.width || after.height !== before.height)) {
          const moved = makeRoom(p.level, p.path, before, after)
          setPositions((all) => ({ ...all, ...moved }))
          return
        }
      }
    }
    pending.current = null
    const id = p.path.split('.')[0]
    const before = p.top[id]
    const after = sizesNow()[id]
    if (!before || !after || (before.width === after.width && before.height === after.height)) {
      return
    }
    const moved = makeRoom(p.top, id, before, after)
    setPositions((all) => ({ ...all, ...moved }))
  })
  useEffect(() => {
    settle()
  }, [groups, wanted.length])

  /** Makes room for the group at `path` when its size changes after the next render. */
  const toggleGroup = (path: string): void => {
    a.remember(false)
    const parent = path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : null
    const hasMoved =
      !!parent &&
      Object.keys(innerOf(positions)).some(
        (k) => k.startsWith(`${parent}.`) && !k.slice(parent.length + 1).includes('.')
      )
    pending.current = {
      path,
      top: topBoxes(groups),
      level: hasMoved && parent ? levelBoxes(groups, parent) : null,
      innerDone: false
    }
    setExpanded((e) => toggle(e, path))
  }
  /** A node pointed at another workflow: its group's new size pushes its neighbours aside. */
  const roomFor = (id: string): void => {
    pending.current = { path: id, top: topBoxes(groups), level: null, innerDone: true }
  }

  const autoLayout = (
    d: Draft,
    dir: Direction,
    pg: PageSpec | null,
    open: Set<string> = expanded,
    text: TerminalText = terminalText
  ): PageResult =>
    pageLayout(
      d,
      dir,
      pg,
      (maxLen) => groupsFor(expansions, open, d.nodes, dir, maxLen, {}, text),
      sizes.current,
      text
    )
  const relayoutAll = (
    d: Draft,
    dir: Direction,
    pg: PageSpec | null,
    text: TerminalText = terminalText
  ): void => {
    const r = autoLayout(d, dir, pg, expanded, text)
    setPositions(r.positions)
    a.setRoutes(r.routes)
    a.setFoldLen(r.maxLen)
  }
  const measured = (s: Record<string, Size>): void => {
    sizes.current = {
      ...sizes.current,
      ...Object.fromEntries(Object.entries(s).filter(([id]) => !groups[id]))
    }
    if (draft && unmeasured.current === draft.id) {
      unmeasured.current = null
      relayoutAll(draft, direction, a.page)
    }
  }

  /** A saved arrangement replaced the automatic one: skip the first-measure layout. */
  const keepSaved = (): void => {
    unmeasured.current = null
  }

  return { groups, toggleGroup, roomFor, relayoutAll, measured, keepSaved }
}
