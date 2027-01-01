// Kind: new. Saved layouts: node positions persist per workflow (acceptance criterion 3).
import { describe, expect, it } from 'vitest'

type Point = { x: number; y: number }
type SavedLayout = {
  positions: Record<string, Point>
  routes: Record<string, unknown>
  fold: number | null
}
type LayoutPort = {
  read: (id: string) => Promise<unknown>
  write: (id: string, layout: SavedLayout) => Promise<void>
}
type LayoutStore = {
  load: (id: string) => Promise<SavedLayout | null>
  save: (id: string, layout: SavedLayout) => void
  flush: () => Promise<void>
}
type Mod = {
  cleanLayout: (raw: unknown, known?: ReadonlySet<string>) => SavedLayout
  createLayoutStore: (port: LayoutPort, options?: { debounceMs?: number }) => LayoutStore
}

const files = import.meta.glob('./layout-store.ts')

async function mod(): Promise<Mod> {
  const load = files['./layout-store.ts']
  expect(load, 'layout-store/layout-store.ts exists').toBeDefined()
  const m: unknown = load ? await load() : {}
  const clean = typeof m === 'object' && m !== null ? Reflect.get(m, 'cleanLayout') : undefined
  const create =
    typeof m === 'object' && m !== null ? Reflect.get(m, 'createLayoutStore') : undefined
  expect(typeof clean, 'exports cleanLayout').toBe('function')
  expect(typeof create, 'exports createLayoutStore').toBe('function')
  return {
    cleanLayout: (raw, known) => Reflect.apply(clean, undefined, [raw, known]),
    createLayoutStore: (port, options) => Reflect.apply(create, undefined, [port, options])
  }
}

function memoryPort(initial: Record<string, unknown> = {}): {
  port: LayoutPort
  disk: Map<string, unknown>
} {
  const disk = new Map<string, unknown>(Object.entries(initial))
  return {
    disk,
    port: {
      read: async (id) => disk.get(id) ?? null,
      write: async (id, layout) => {
        disk.set(id, structuredClone(layout))
      }
    }
  }
}

describe('cleanLayout [new]', () => {
  it('keeps valid positions and drops NaN, strings and malformed fields', async () => {
    const { cleanLayout } = await mod()
    const out = cleanLayout({
      positions: { a: { x: 1, y: 2 }, b: { x: Number.NaN, y: 3 }, c: { x: '4', y: 5 }, d: 'nope' },
      routes: 'nope',
      fold: -3
    })
    expect(out).toEqual({ positions: { a: { x: 1, y: 2 } }, routes: {}, fold: null })
  })

  it('drops positions of nodes that no longer exist', async () => {
    const { cleanLayout } = await mod()
    const out = cleanLayout(
      { positions: { a: { x: 1, y: 2 }, gone: { x: 5, y: 6 } }, routes: {}, fold: 900 },
      new Set(['a'])
    )
    expect(out.positions).toEqual({ a: { x: 1, y: 2 } })
    expect(out.fold).toBe(900)
  })
})

describe('createLayoutStore [new]', () => {
  it('saves then loads the same layout per workflow, across a fresh store (reload)', async () => {
    const { createLayoutStore } = await mod()
    const { port } = memoryPort()
    const layout: SavedLayout = { positions: { a: { x: 10, y: 20 } }, routes: {}, fold: 700 }

    const first = createLayoutStore(port, { debounceMs: 0 })
    first.save('wf-one', layout)
    await first.flush()

    const reloaded = createLayoutStore(port, { debounceMs: 0 })
    expect(await reloaded.load('wf-one')).toEqual(layout)
    expect(await reloaded.load('wf-two')).toBeNull()
  })

  it('writes only the latest of several quick saves', async () => {
    const { createLayoutStore } = await mod()
    const writes: SavedLayout[] = []
    const port: LayoutPort = {
      read: async () => null,
      write: async (_id, l) => void writes.push(structuredClone(l))
    }
    const store = createLayoutStore(port, { debounceMs: 50 })
    store.save('wf', { positions: { a: { x: 1, y: 1 } }, routes: {}, fold: null })
    store.save('wf', { positions: { a: { x: 2, y: 2 } }, routes: {}, fold: null })
    await store.flush()
    expect(writes.at(-1)?.positions.a).toEqual({ x: 2, y: 2 })
    expect(writes.length).toBeLessThanOrEqual(1)
  })

  it('resolves null when the stored layout cannot be read', async () => {
    const { createLayoutStore } = await mod()
    const port: LayoutPort = {
      read: async () => {
        throw new Error('offline')
      },
      write: async () => {}
    }
    expect(await createLayoutStore(port).load('wf')).toBeNull()
  })

  it('never throws to the UI when a write fails', async () => {
    const { createLayoutStore } = await mod()
    const port: LayoutPort = {
      read: async () => null,
      write: async () => {
        throw new Error('disk full')
      }
    }
    const store = createLayoutStore(port, { debounceMs: 0 })
    expect(() => store.save('wf', { positions: {}, routes: {}, fold: null })).not.toThrow()
    await expect(store.flush()).resolves.toBeUndefined()
  })
})
