import { useCallback, useState } from 'react'
import { checkPage, screenPage, type PageSpec } from '../page/page'
import { loadTarget, saveTarget, type Target } from '../page/settings'
import type { TerminalText } from './layout'
import type { Direction } from './model'

const DIRECTION_KEY = 'orca-planner:direction'
const TEXT_KEY = 'orca-planner:terminal-text'
const TOOL_KEY = 'orca-planner:canvas-tool'

const savedDirection = (): Direction => (localStorage.getItem(DIRECTION_KEY) === 'LR' ? 'LR' : 'TB')
const savedText = (): TerminalText =>
  localStorage.getItem(TEXT_KEY) === 'vertical' ? 'vertical' : 'horizontal'

type CanvasSize = Parameters<typeof screenPage>[0]

export type CanvasView = {
  direction: Direction
  setDirection: (next: Direction) => void
  terminalText: TerminalText
  setTerminalText: (next: TerminalText) => void
  /** The Select tool is on: a drag picks and moves steps. Otherwise it moves the view. */
  selecting: boolean
  setSelecting: (next: boolean) => void
  target: Target
  setTarget: (next: Target) => void
  /** The page the flow is laid out for; null on a Free page. */
  page: PageSpec | null
  canvasSize: CanvasSize
}

/** How the flow is laid out on the canvas, remembered between sessions. */
export function useCanvasView(canvasSize: CanvasSize): CanvasView {
  const [direction, setDirection] = useState<Direction>(savedDirection)
  const [terminalText, setTerminalText] = useState<TerminalText>(savedText)
  const [selecting, setSelecting] = useState(() => localStorage.getItem(TOOL_KEY) === 'select')
  const [target, setTarget] = useState<Target>(loadTarget)
  const pickTool = useCallback((next: boolean): void => {
    setSelecting(next)
    localStorage.setItem(TOOL_KEY, next ? 'select' : 'move')
  }, [])
  return {
    direction,
    setDirection: (next) => {
      setDirection(next)
      localStorage.setItem(DIRECTION_KEY, next)
    },
    terminalText,
    setTerminalText: (next) => {
      setTerminalText(next)
      localStorage.setItem(TEXT_KEY, next)
    },
    selecting,
    setSelecting: pickTool,
    target,
    setTarget: (next) => {
      setTarget(next)
      saveTarget(next)
    },
    page:
      target === 'screen'
        ? screenPage(canvasSize)
        : target && !checkPage(target).length
          ? target
          : null,
    canvasSize
  }
}
