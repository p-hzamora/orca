import { useEffect, useRef, useState } from 'react'
import { observeElementResize } from '@/lib/dom/shared-resize-observer'

/** The element's content size, kept current while it is mounted. */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) {
      return
    }
    const read = (): void => setSize({ width: el.clientWidth, height: el.clientHeight })
    read()
    return observeElementResize(el, read)
  }, [])
  return [ref, size] as const
}
