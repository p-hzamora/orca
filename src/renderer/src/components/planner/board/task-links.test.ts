import { describe, expect, it } from 'vitest'
import { takesArgs } from './task-links'

// `task edit --takes` and `--no-takes` replace every link, so a wrong flag deletes saved links.
describe('takesArgs', () => {
  const saved = [
    { task: 'schema', outputs: ['spec', 'notes'] },
    { task: 'design', outputs: ['mockups'] }
  ]

  it('sends nothing when the links were not read or not edited', () => {
    expect(takesArgs(undefined, [])).toEqual([])
    expect(takesArgs(saved, undefined)).toEqual([])
  })

  it('sends every kept link along with a changed one', () => {
    expect(takesArgs(saved, [saved[0], { task: 'brand', outputs: ['mockups'] }])).toEqual([
      '--takes',
      'schema:spec',
      '--takes',
      'schema:notes',
      '--takes',
      'brand:mockups'
    ])
  })

  it('clears the links only when the person removed them all', () => {
    expect(takesArgs(saved, [])).toEqual(['--no-takes'])
    expect(takesArgs([], [])).toEqual([])
  })
})
