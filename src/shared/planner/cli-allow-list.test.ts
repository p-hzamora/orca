import { describe, expect, it } from 'vitest'
import { checkCliRequest } from './cli-allow-list'

// Kind: new (module does not exist yet). Security boundary for the planner CLI channel.
describe('checkCliRequest [new]', () => {
  const refused: [string, unknown][] = [
    ['unknown command group', { argv: ['shell', 'rm'] }],
    ['removed program group [new]', { argv: ['program', 'list'] }],
    ['empty argv', { argv: [] }],
    ['numeric arg', { argv: ['task', 'list', 42] }],
    ['null arg', { argv: ['task', null] }],
    ['object arg', { argv: ['task', {}] }],
    ['argv not an array', { argv: 'task list' }],
    [
      'store group is not allow-listed [guard]',
      { argv: ['store', 'import', '--from', '/x', '--yes'] }
    ],
    ['store list is not allow-listed [guard]', { argv: ['store', 'list'] }],
    ['--store flag', { argv: ['task', 'list', '--store', '/tmp/x'] }],
    ['--store=value flag', { argv: ['task', 'list', '--store=/tmp/x'] }],
    ['--backend flag', { argv: ['task', 'list', '--backend', 'x'] }],
    ['--env-file flag', { argv: ['task', 'list', '--env-file', '/tmp/e'] }],
    ['missing uploaded file', { argv: ['import', '--path', '@file:missing.md'], files: {} }],
    [
      'path-traversal file name',
      { argv: ['import', '--path', '@file:../evil'], files: { '../evil': 'x' } }
    ],
    [
      '65-char file name',
      { argv: ['import', '--path', `@file:${'a'.repeat(65)}`], files: { ['a'.repeat(65)]: 'x' } }
    ],
    [
      'import with unknown flag',
      { argv: ['import', '--path', '@file:a.md', '--exec', 'x'], files: { 'a.md': 'x' } }
    ]
  ]

  it.each(refused)('refuses %s', (_name, req) => {
    const result = checkCliRequest(req)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('bridge_error')
    }
  })

  it('accepts task list', () => {
    const result = checkCliRequest({ argv: ['task', 'list'] })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.argv).toEqual(['task', 'list'])
    }
  })

  it.each([['task list'], ['step-definition list'], ['plan show']])('accepts %s [new]', (cmd) => {
    const argv = cmd.split(' ')
    const result = checkCliRequest({ argv })
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.argv).toEqual(argv)
    }
  })

  it('accepts import with an uploaded file', () => {
    const result = checkCliRequest({
      argv: ['import', '--path', '@file:a.md'],
      files: { 'a.md': 'x' }
    })
    expect(result.ok).toBe(true)
  })
})

// Kind per row in the name: [guard] passes on the current group check, [new] needs the contract's @file rule for task edit.
describe('checkCliRequest plan list, plan delete, task edit', () => {
  const accepted: [string, { argv: string[]; files?: Record<string, string> }][] = [
    ['plan list [guard]', { argv: ['plan', 'list'] }],
    ['plan list --json [guard]', { argv: ['plan', 'list', '--json'] }],
    ['plan delete [guard]', { argv: ['plan', 'delete', 'demo'] }],
    ['plan delete --force [guard]', { argv: ['plan', 'delete', 'demo', '--force'] }],
    ['plan delete --yes --force [guard]', { argv: ['plan', 'delete', 'demo', '--yes', '--force'] }],
    [
      'task edit with an uploaded request [new]',
      {
        argv: ['task', 'edit', 't-abc', '--request', '@file:request.md', '--yes'],
        files: { 'request.md': 'x' }
      }
    ]
  ]

  it.each(accepted)('accepts %s', (_name, req) => {
    const result = checkCliRequest(req)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.argv).toEqual(req.argv)
    }
  })

  const refusedNew: [string, unknown][] = [
    ['plan list --store [guard]', { argv: ['plan', 'list', '--store', '/tmp/x'] }],
    [
      'plan delete --backend [guard]',
      { argv: ['plan', 'delete', 'demo', '--yes', '--backend', 'sqlite'] }
    ],
    ['task edit --env-file [guard]', { argv: ['task', 'edit', 't-abc', '--env-file', '/tmp/e'] }],
    [
      'task edit with a missing uploaded file [new]',
      { argv: ['task', 'edit', 't-abc', '--request', '@file:missing.md', '--yes'], files: {} }
    ],
    [
      'task edit with a path-traversal file name [new]',
      {
        argv: ['task', 'edit', 't-abc', '--request', '@file:../evil', '--yes'],
        files: { '../evil': 'x' }
      }
    ]
  ]

  it.each(refusedNew)('refuses %s', (_name, req) => {
    const result = checkCliRequest(req)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe('bridge_error')
    }
  })
})
