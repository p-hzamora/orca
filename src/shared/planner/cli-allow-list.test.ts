import { describe, expect, it } from 'vitest'
import { checkCliRequest } from './cli-allow-list'

describe('checkCliRequest', () => {
  it('refuses a command group outside the allow-list', () => {
    expect(checkCliRequest({ argv: ['rm', '-rf', '/'] }).ok).toBe(false)
  })

  it('refuses non-string arguments and forbidden global options', () => {
    expect(checkCliRequest({ argv: ['plan', 7] }).ok).toBe(false)
    expect(checkCliRequest({ argv: ['plan', 'list', '--store=/tmp/x'] }).ok).toBe(false)
  })

  it('refuses a @file: token that names no uploaded file', () => {
    expect(checkCliRequest({ argv: ['import', '--path', '@file:image'] }).ok).toBe(false)
    expect(checkCliRequest({ argv: ['import', '--path', '/etc/passwd'], files: {} }).ok).toBe(false)
  })

  it('accepts a listed command with its uploaded file', () => {
    expect(
      checkCliRequest({
        argv: ['import', '--path', '@file:image', '--dry-run'],
        files: { image: 'x' }
      })
    ).toEqual({
      ok: true,
      argv: ['import', '--path', '@file:image', '--dry-run'],
      files: { image: 'x' }
    })
  })
})
