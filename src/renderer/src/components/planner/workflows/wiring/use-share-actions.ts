import { useRef } from 'react'
import type { Scene } from '../share'
import type { SceneSource } from './use-scene-source'

/** The canvas fills `sceneRef`; Share reads it at click time. */
export function useShareActions(id: string | null): {
  sceneRef: SceneSource
  getScene: () => Scene | null
  fileName: string
} {
  const sceneRef: SceneSource = useRef<(() => Scene) | null>(null)
  return { sceneRef, getScene: () => sceneRef.current?.() ?? null, fileName: id ?? 'workflow' }
}
