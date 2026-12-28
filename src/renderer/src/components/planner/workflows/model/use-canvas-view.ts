import { useState } from 'react'
import { checkPage, screenPage, type PageSpec } from '../page/page'
import { loadTarget, saveTarget, type Target } from '../page/settings'
import type { TerminalText } from './layout'
import type { Direction } from './model'
import { useElementSize } from './use-element-size'

const DIRECTION_KEY = 'orca-planner:direction'
const TEXT_KEY = 'orca-planner:terminal-text'

const savedDirection = (): Direction => (localStorage.getItem(DIRECTION_KEY) === 'LR' ? 'LR' : 'TB')
const savedText = (): TerminalText =>
  localStorage.getItem(TEXT_KEY) === 'vertical' ? 'vertical' : 'horizontal'

export type CanvasView = {
  direction: Direction
  setDirection: (next: Direction) => void
  terminalText: TerminalText
  setTerminalText: (next: TerminalText) => void
  target: Target
  setTarget: (next: Target) => void
  /** The page the flow is laid out for; null on a Free page. */
  page: PageSpec | null
  canvasBox: ReturnType<typeof useElementSize<HTMLDivElement>>[0]
  canvasSize: ReturnType<typeof useElementSize<HTMLDivElement>>[1]
}

/** How the flow is laid out on the canvas, remembered between sessions. */
export function useCanvasView(): CanvasView {
  const [direction, setDirection] = useState<Direction>(savedDirection)
  const [terminalText, setTerminalText] = useState<TerminalText>(savedText)
  const [target, setTarget] = useState<Target>(loadTarget)
  const [canvasBox, canvasSize] = useElementSize<HTMLDivElement>()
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
    canvasBox,
    canvasSize
  }
}
