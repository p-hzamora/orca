import type { ReactFlowInstance } from '@xyflow/react'
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { intersects, type Box, type Size } from './layout'
import type { Direction, Draft, Point } from './model'

type Flow = ReactFlowInstance
type OptionsStore = { setState: (patch: Record<string, unknown>) => void }

/** Right-drag on the canvas draws a box; every node it touches joins the group. */
export function usePickBox(a: {
  flow: Flow
  optionsStore: OptionsStore
  draft: Draft
  positions: Record<string, Point>
  sizeOf: (id: string) => Size
  setToggling: (on: boolean) => void
  setGroup: (g: Set<string>) => void
  onSelect: (id: string | null) => void
  /** A right-click that did not drag, with the element it landed on. */
  onRightClick?: (click: { target: HTMLElement; x: number; y: number }) => void
}): {
  box: { x0: number; y0: number; x1: number; y1: number } | null
  wrapper: React.RefObject<HTMLDivElement | null>
  pickBox: (event: ReactPointerEvent<HTMLDivElement>) => void
} {
  const {
    flow,
    optionsStore,
    draft,
    positions,
    sizeOf,
    setToggling,
    setGroup,
    onSelect,
    onRightClick
  } = a
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)
  const pickBox = (event: ReactPointerEvent<HTMLDivElement>) => {
    setToggling(event.shiftKey || event.ctrlKey || event.metaKey)
    if (event.button !== 2) {
      return
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: pointer events on the canvas come from elements.
    const target = event.target as HTMLElement
    if (!target.closest('.react-flow__renderer') || target.closest('.react-flow__panel')) {
      return
    }
    event.preventDefault()
    const origin = wrapper.current!.getBoundingClientRect()
    const start = { x0: event.clientX - origin.left, y0: event.clientY - origin.top }
    setBox({ ...start, x1: start.x0, y1: start.y0 })
    const move = (e: PointerEvent) =>
      setBox({ ...start, x1: e.clientX - origin.left, y1: e.clientY - origin.top })
    const up = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setBox(null)
      if (Math.abs(e.clientX - event.clientX) < 4 && Math.abs(e.clientY - event.clientY) < 4) {
        onRightClick?.({ target, x: e.clientX, y: e.clientY })
        return
      }
      const a = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
      const b = flow.screenToFlowPosition({ x: e.clientX, y: e.clientY })
      const area: Box = {
        x: Math.min(a.x, b.x),
        y: Math.min(a.y, b.y),
        width: Math.abs(a.x - b.x),
        height: Math.abs(a.y - b.y)
      }
      const hit = draft.nodes
        .filter((n) => positions[n.id] && intersects(area, { ...positions[n.id], ...sizeOf(n.id) }))
        .map((n) => n.id)
      setGroup(new Set(hit))
      onSelect(hit.length === 1 ? hit[0] : null)
      // Show React Flow's selection frame around the group: drag it (or any node in it) to move all.
      if (hit.length > 1) {
        setTimeout(() => optionsStore.setState({ nodesSelectionActive: true }), 0)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return { box, wrapper, pickBox }
}

/** On a narrow screen open at the start of the flow, readable, instead of fitting all of it. */
export function useFraming(a: {
  flow: Flow
  draft: Draft
  direction: Direction
  positions: Record<string, Point>
  ready: boolean
}): void {
  const { flow, draft, direction, positions, ready } = a
  const framed = useRef<string | null>(null)
  const along = (p: Point | undefined) => (direction === 'LR' ? p?.x : p?.y) ?? 0
  const frame = useEffectEvent(() => {
    const view = `${draft.id}:${direction}`
    if (!ready || framed.current === view) {
      return undefined
    }
    const motionMs = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 250
    const turned = framed.current?.startsWith(`${draft.id}:`)
    framed.current = view
    let timer: ReturnType<typeof setTimeout> | undefined
    const start = (count: number) =>
      [...draft.nodes]
        .sort((a, b) => along(positions[a.id]) - along(positions[b.id]))
        .slice(0, count)
    if (window.matchMedia('(max-width: 767px)').matches) {
      void flow.fitView({ nodes: start(3).map((n) => ({ id: n.id })), maxZoom: 0.9, padding: 0.4 })
    } else if (direction === 'LR') {
      // A long flow laid sideways does not fit readable: open on its first stages.
      const nodes = start(8).map((n) => ({ id: n.id }))
      timer = setTimeout(
        () =>
          void flow.fitView({
            nodes,
            padding: 0.1,
            minZoom: 0.55,
            maxZoom: 1,
            duration: turned ? motionMs : 0
          }),
        60
      )
    } else if (turned) {
      // Same workflow turned the other way: frame the new shape.
      timer = setTimeout(
        () => void flow.fitView({ padding: 0.15, minZoom: 0.55, maxZoom: 1, duration: motionMs }),
        60
      )
    }
    return () => clearTimeout(timer)
  })
  useEffect(() => frame(), [ready, draft.id, direction])
}

/** A step dragged from the palette lands where it is dropped. */
export function stepDropHandlers(
  flow: Flow,
  onDropStep: (stepRef: string, at: Point) => void
): { onDragOver: (event: DragEvent) => void; onDrop: (event: DragEvent) => void } {
  return {
    onDragOver: (event) => {
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
    },
    onDrop: (event) => {
      event.preventDefault()
      const ref = event.dataTransfer.getData('application/x-orca-step')
      if (ref) {
        onDropStep(ref, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }))
      }
    }
  }
}
