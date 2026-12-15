/**
 * The alignment state one canvas shares: the guide lines on show, whether Alt is held, and the
 * line every edge currently draws, so a dragged edge can align with the others. Kept in refs where
 * it changes on every render, so registering a line never re-renders the canvas.
 */
import { ViewportPortal } from '@xyflow/react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import type { Guide, Point } from './snap'

type Align = {
  guides: Guide[]
  setGuides: (g: Guide[]) => void
  /** Alt is held: place freely, no snapping. */
  alt: () => boolean
  /** Record the line an edge draws now (null when it goes away). */
  register: (id: string, line: Point[] | null) => void
  /** Every registered line except the given edge's own. */
  others: (id: string) => Point[][]
  /** Every edge's line as drawn now, by edge ID: what an export draws. */
  lines: () => Map<string, Point[]>
}

const AlignContext = createContext<Align | null>(null)

export function AlignProvider({ children }: { children: ReactNode }) {
  const [guides, setGuides] = useState<Guide[]>([])
  const alt = useRef(false)
  const lines = useRef(new Map<string, Point[]>())
  useEffect(() => {
    const track = (e: KeyboardEvent | PointerEvent) => (alt.current = e.altKey)
    window.addEventListener('pointermove', track)
    window.addEventListener('keydown', track)
    window.addEventListener('keyup', track)
    return () => {
      window.removeEventListener('pointermove', track)
      window.removeEventListener('keydown', track)
      window.removeEventListener('keyup', track)
    }
  }, [])
  const register = useCallback((id: string, line: Point[] | null) => {
    if (line) {
      lines.current.set(id, line)
    } else {
      lines.current.delete(id)
    }
  }, [])
  const others = useCallback(
    (id: string) => [...lines.current].filter(([k]) => k !== id).map(([, l]) => l),
    []
  )
  const all = useCallback(() => new Map(lines.current), [])
  const value = useMemo(
    () => ({ guides, setGuides, alt: () => alt.current, register, others, lines: all }),
    [guides, register, others, all]
  )
  return <AlignContext.Provider value={value}>{children}</AlignContext.Provider>
}

export function useAlign(): Align {
  const align = useContext(AlignContext)
  if (!align) {
    throw new Error('useAlign needs an AlignProvider around the canvas')
  }
  return align
}

/** The dashed guide lines, drawn in flow coordinates; render inside <ReactFlow>. */
export function AlignGuides() {
  const { guides } = useAlign()
  return (
    <ViewportPortal>
      {guides.map((g) => (
        <div
          key={`${g.axis}${g.at}`}
          aria-hidden
          data-guide={g.axis}
          className="pointer-events-none absolute border-callout-note/80"
          style={
            g.axis === 'x'
              ? {
                  left: g.at,
                  top: -100000,
                  height: 200000,
                  borderLeftWidth: 1,
                  borderLeftStyle: 'dashed'
                }
              : {
                  top: g.at,
                  left: -100000,
                  width: 200000,
                  borderTopWidth: 1,
                  borderTopStyle: 'dashed'
                }
          }
        />
      ))}
    </ViewportPortal>
  )
}

/** Tells the canvas the line an edge draws, so a dragged edge can align with it. */
export function RegisterLine({ id, line }: { id: string; line: Point[] }): null {
  const align = useAlign()
  useEffect(() => {
    align.register(id, line)
    return () => align.register(id, null)
  }, [align, id, line])
  return null
}
