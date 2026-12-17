// [new] Case 1: prune selection (data, not prose).
import { describe, expect, it } from 'vitest'
import { pruneCommands, pruneSummary } from './prune'

describe('pruneCommands', () => {
  it('prunes the stores the library shows', () => {
    expect(pruneCommands('project')).toEqual([['step-definition', 'prune', '--yes']])
    expect(pruneCommands('user')).toEqual([['step-definition', 'prune', '--user', '--yes']])
    expect(pruneCommands('all')).toEqual([
      ['step-definition', 'prune', '--yes'],
      ['step-definition', 'prune', '--user', '--yes']
    ])
  })
})

describe('pruneSummary', () => {
  it('lists what went and what a workflow keeps', () => {
    expect(
      pruneSummary([{ layer: 'user', removed: ['a@1'], kept: { 'b@1': ['workflow:w@1'] } }])
    ).toEqual({
      removed: ['a@1'],
      kept: [{ ref: 'b@1', users: ['workflow:w@1'] }]
    })
  })

  it('returns nothing when there was nothing to prune', () => {
    expect(pruneSummary([{ layer: 'project', removed: [], kept: {} }])).toEqual({
      removed: [],
      kept: []
    })
  })
})
