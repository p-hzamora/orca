// Kind: new. Grouping a connected selection into a new workflow (acceptance criterion 1).
// Real group/extract code with in-memory ports; modules load through import.meta.glob.
import { describe, expect, it } from 'vitest'
import type { Draft, DraftEdge, DraftNode } from '../../model/model'
import { toYaml } from '../../model/model'

type Scope = 'project' | 'user'
type Repo = {
  create: (id: string, yaml: string, scope: Scope) => Promise<void>
  edit: (id: string, yaml: string) => Promise<void>
  remove: (id: string) => Promise<void>
  list: () => Promise<string[]>
  read: (id: string) => Promise<string>
}
type Validator = { validate: (yaml: string) => Promise<unknown[]> }
type Preview =
  | { ok: true; movedSteps: string[]; inputs: string[]; outputs: string[] }
  | { ok: false; reason: string }
type GroupResult = { newId: string; sourceDraft: Draft; subflowNodeId: string }
type UseCases = {
  preview: (selection: { source: string; nodeIds: string[] }, draft: Draft) => Promise<Preview>
  group: (
    request: { selection: { source: string; nodeIds: string[] }; newId: string; scope: Scope },
    draft: Draft
  ) => Promise<GroupResult>
}

const files = import.meta.glob('./group-use-case.ts')

async function useCases(repository: Repo, validator: Validator): Promise<UseCases> {
  const load = files['./group-use-case.ts']
  expect(load, 'group/domain/group-use-case.ts exists').toBeDefined()
  const m: unknown = load ? await load() : {}
  const create =
    typeof m === 'object' && m !== null ? Reflect.get(m, 'createGroupUseCases') : undefined
  expect(typeof create, 'exports createGroupUseCases').toBe('function')
  const made: unknown = Reflect.apply(create, undefined, [{ repository, validator }])
  return {
    preview: (s, d) => Reflect.get(Object(made), 'preview')(s, d),
    group: (r, d) => Reflect.get(Object(made), 'group')(r, d)
  }
}

const step = (id: string, uses: string): DraftNode => ({
  id,
  label: id.toUpperCase(),
  uses,
  kind: 'task',
  resolve: null,
  by: null,
  with: {},
  when: {},
  maxLoops: null,
  outputs: {}
})
const edge = (source: string, target: string): DraftEdge => ({ source, target, label: null })
const source = (): Draft => ({
  id: 'src',
  description: 'Source',
  params: {},
  nodes: [
    step('a', 'a-step@1'),
    step('b', 'b-step@1'),
    step('c', 'c-step@1'),
    step('d', 'd-step@1')
  ],
  edges: [edge('a', 'b'), edge('b', 'c'), edge('c', 'd')]
})

function fakeRepo(failEdit = false): {
  repository: Repo
  validator: Validator
  store: Map<string, string>
  calls: string[]
} {
  const store = new Map<string, string>([['src', toYaml(source())]])
  const calls: string[] = []
  const repository: Repo = {
    create: async (id, yaml) => {
      calls.push(`create:${id}`)
      store.set(id, yaml)
    },
    edit: async (id, yaml) => {
      calls.push(`edit:${id}`)
      if (failEdit && id === 'src') {
        throw new Error('cli failed')
      }
      store.set(id, yaml)
    },
    remove: async (id) => {
      calls.push(`remove:${id}`)
      store.delete(id)
    },
    list: async () => [...store.keys()],
    read: async (id) => store.get(id) ?? ''
  }
  const validator: Validator = { validate: async () => [] }
  return { repository, validator, store, calls }
}

describe('group use case [new]', () => {
  it('extracts a connected selection into a valid workflow and a sub-workflow node in the parent', async () => {
    const { repository, validator, store } = fakeRepo()
    const { group } = await useCases(repository, validator)

    const result = await group(
      { selection: { source: 'src', nodeIds: ['b', 'c'] }, newId: 'sub-bc', scope: 'project' },
      source()
    )

    expect(result.newId).toBe('sub-bc')
    const created = store.get('sub-bc') ?? ''
    expect(created).toContain('id: sub-bc')
    expect(created).toContain('b-step@1')
    expect(created).toContain('c-step@1')
    expect(created).not.toContain('a-step@1')

    const parent = result.sourceDraft
    expect(parent.nodes).toHaveLength(3)
    expect(parent.nodes.map((n) => n.id)).not.toContain('b')
    expect(parent.nodes.map((n) => n.id)).not.toContain('c')
    const sub = parent.nodes.find((n) => n.id === result.subflowNodeId)
    expect(sub?.uses).toBe('workflow:sub-bc@1')
    expect(parent.edges).toEqual(
      expect.arrayContaining([
        { source: 'a', target: result.subflowNodeId, label: null },
        { source: result.subflowNodeId, target: 'd', label: null }
      ])
    )
    expect(parent.edges).toHaveLength(2)
    expect(store.get('src')).toContain('workflow:sub-bc@1')
  })

  it('refuses a selection with a gap and touches the repository zero times', async () => {
    const { repository, validator, calls } = fakeRepo()
    const { preview, group } = await useCases(repository, validator)

    const shown = await preview({ source: 'src', nodeIds: ['b', 'd'] }, source())
    expect(shown).toMatchObject({ ok: false, reason: 'not-connected' })
    await expect(
      group(
        { selection: { source: 'src', nodeIds: ['b', 'd'] }, newId: 'sub-bd', scope: 'project' },
        source()
      )
    ).rejects.toThrow()
    expect(calls).toEqual([])
  })

  it('compensates when saving the source fails: new workflow removed, source untouched', async () => {
    const { repository, validator, store } = fakeRepo(true)
    const initial = new Map(store)
    const { group } = await useCases(repository, validator)

    await expect(
      group(
        { selection: { source: 'src', nodeIds: ['b', 'c'] }, newId: 'sub-bc', scope: 'project' },
        source()
      )
    ).rejects.toThrow()
    expect(store).toEqual(initial)
  })
})
