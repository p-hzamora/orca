// [new] Case 2: mention query parsing.
import { describe, expect, it } from 'vitest'
import type { CatalogItem } from '../../../../../../shared/planner/planner-types'
import { applyMention, extractMentions, findTrigger, rankItems } from './query'

const item = (name: string, description = ''): CatalogItem => ({
  name,
  description,
  source: 'user'
})

describe('findTrigger', () => {
  // D1 [new] case 1
  it.each([
    ['/', 1, { kind: 'skill', start: 0, query: '' }],
    ['foo /do', 7, { kind: 'skill', start: 4, query: 'do' }],
    ['line\n@py', 8, { kind: 'agent', start: 5, query: 'py' }],
    ['@py', 3, { kind: 'agent', start: 0, query: 'py' }],
    ['/usr/bin', 8, { kind: 'skill', start: 0, query: 'usr/bin' }],
    ['@python-suite:te', 16, { kind: 'agent', start: 0, query: 'python-suite:te' }]
  ] as const)('%j at %i is a trigger', (text, caret, expected) => {
    expect(findTrigger(text, caret)).toEqual(expected)
  })

  it.each([
    ['a/b', 3],
    ['a@b', 3],
    ['foo /do', 3],
    ['/do ', 4],
    ['', 0],
    ['plain', 5]
  ] as const)('%j at %i is no trigger', (text, caret) => {
    expect(findTrigger(text, caret)).toBeNull()
  })
})

describe('rankItems', () => {
  // D2 [new] case 2
  it('orders name prefix, then name substring, then description, alphabetical within a tier', () => {
    const items = [item('docx'), item('pdf', 'Read docs as PDF'), item('my-docs'), item('docs')]
    expect(rankItems(items, 'doc').map((i) => i.name)).toEqual(['docs', 'docx', 'my-docs', 'pdf'])
  })

  it('treats the part after the plugin prefix as a name prefix', () => {
    const items = [item('latest'), item('python-suite:test-writer')]
    expect(rankItems(items, 'test').map((i) => i.name)).toEqual([
      'python-suite:test-writer',
      'latest'
    ])
  })

  it('matches a query with a colon inside the name', () => {
    const items = [item('python-suite:test-writer'), item('reviewer')]
    expect(rankItems(items, 'suite:te').map((i) => i.name)).toEqual(['python-suite:test-writer'])
  })

  it('ignores case', () => {
    const items = [item('docx'), item('docs')]
    expect(rankItems(items, 'DOC').map((i) => i.name)).toEqual(['docs', 'docx'])
  })

  it('returns every item alphabetically for an empty query and does not mutate the input', () => {
    const items = [item('b'), item('a'), item('c')]
    expect(rankItems(items, '').map((i) => i.name)).toEqual(['a', 'b', 'c'])
    expect(items.map((i) => i.name)).toEqual(['b', 'a', 'c'])
  })

  it('drops items that match nowhere', () => {
    expect(rankItems([item('pdf', 'PDF files')], 'zzz')).toEqual([])
  })
})

describe('applyMention', () => {
  // D3 [new] case 3
  it('replaces trigger and query, adds a space and puts the caret after it', () => {
    const text = 'hello /dorest'
    expect(applyMention(text, findTrigger('hello /do', 9)!, item('docs'))).toEqual({
      text: 'hello /docs rest',
      caret: 12
    })
  })

  it('reuses a following space instead of adding another', () => {
    expect(applyMention('a /sk b', findTrigger('a /sk b', 5)!, item('skills'))).toEqual({
      text: 'a /skills b',
      caret: 10
    })
  })

  it('inserts an agent with @ at the end of the text', () => {
    expect(applyMention('@p', findTrigger('@p', 2)!, item('python-suite:test-writer'))).toEqual({
      text: '@python-suite:test-writer ',
      caret: 26
    })
  })
})

describe('applyMention when the text already holds the mention', () => {
  it('keeps the text and moves the caret past the existing space', () => {
    expect(applyMention('/docs x', findTrigger('/docs x', 5)!, item('docs'))).toEqual({
      text: '/docs x',
      caret: 6
    })
  })
})

describe('extractMentions', () => {
  it('lists skills and agents in order of first use, without repeats', () => {
    const text =
      '/sdd-workflow first.\nThen ask @python-suite:test-writer, and /sdd-workflow again; @reviewer'
    expect(extractMentions(text)).toEqual({
      skills: ['sdd-workflow'],
      agents: ['python-suite:test-writer', 'reviewer']
    })
  })

  it('drops trailing punctuation but keeps a plugin prefix', () => {
    expect(extractMentions('Use /caveman:compress, /a. (b) @x)')).toEqual({
      skills: ['caveman:compress', 'a'],
      agents: ['x']
    })
  })

  it.each([
    'cd /tmp/x',
    'npm i @types/node',
    'mail me@host.org',
    'a/b',
    'just / or @',
    '`/quoted`'
  ])('finds no mention in %j', (text) => {
    expect(extractMentions(text)).toEqual({ skills: [], agents: [] })
  })
})
