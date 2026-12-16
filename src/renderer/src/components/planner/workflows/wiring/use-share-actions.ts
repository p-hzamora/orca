import { useRef } from 'react'
import type { Scene } from '../share'
import type { SceneReader, SetSceneReader } from './use-scene-source'

/** The canvas hands over a scene reader; Share calls it at click time. */
export function useShareActions(id: string | null): {
  setScene: SetSceneReader
  getScene: () => Scene | null
  fileName: string
} {
  const reader = useRef<SceneReader | null>(null)
  return {
    setScene: (next) => {
      reader.current = next
    },
    getScene: () => reader.current?.() ?? null,
    fileName: id ?? 'workflow'
  }
}
