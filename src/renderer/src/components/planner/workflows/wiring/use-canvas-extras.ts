import { useEffect } from 'react'
import type { FloatingFlowEdge } from '../FloatingEdge'
import { useSceneSource, type SceneSource } from './use-scene-source'
import { useSelectionMenu, type RightClick } from './use-selection-menu'

export type CanvasExtras = {
  /** Filled with a reader of the picture as drawn, for Share. */
  sceneRef: SceneSource
  /** The picked nodes changed. */
  onPicks: (picks: ReadonlySet<string>) => void
  /** A right-click on a picked node or the frame over the picks, at the pointer. */
  onGroupMenu: (at: { x: number; y: number }) => void
}

/** What the canvas hands the editor's extras: the scene, the picks, and the right-click that opens the group menu. */
export function useCanvasExtras(
  extras: CanvasExtras | undefined,
  edges: FloatingFlowEdge[],
  picks: ReadonlySet<string>
): (click: RightClick) => void {
  useSceneSource(extras?.sceneRef, edges)
  const onPicks = extras?.onPicks
  useEffect(() => onPicks?.(picks), [picks, onPicks])
  const onGroupMenu = extras?.onGroupMenu
  return useSelectionMenu({ picks, onGroupMenu: onGroupMenu && ((_ids, at) => onGroupMenu(at)) })
}
