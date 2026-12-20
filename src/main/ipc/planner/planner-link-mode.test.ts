import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLinkMode } from './planner-link-mode'

// Kind: new (planner-link-mode.ts does not exist yet). Security boundary + data loss, real fs.
const PLAN = `id: demo
tasks:
  a: {}
  b: {}
links:
  - from: a
    to: b
    mode: after-output # keep
`

let root: string
let project: string
let outside: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'link-mode-'))
  project = join(root, 'project')
  outside = join(root, 'outside.yaml')
  await mkdir(project, { recursive: true })
  await writeFile(outside, PLAN)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('setLinkMode [new]', () => {
  it('[guard] refuses a plan file under another project than the one given', async () => {
    const other = join(root, 'other')
    await mkdir(other, { recursive: true })
    const file = join(other, 'plan.yaml')
    await writeFile(file, PLAN)
    const reply = await setLinkMode(
      { planFile: file, from: 'a', to: 'b', mode: 'after-task' },
      project
    )
    expect(reply.ok).toBe(false)
    expect(await readFile(file, 'utf8')).toBe(PLAN)
  })

  it('[guard] refuses every file when there is no project', async () => {
    const reply = await setLinkMode(
      { planFile: outside, from: 'a', to: 'b', mode: 'after-task' },
      null
    )
    expect(reply.ok).toBe(false)
    expect(await readFile(outside, 'utf8')).toBe(PLAN)
  })

  it('writes the mode of an uncompiled plan and nothing else', async () => {
    const file = join(project, 'plan.yaml')
    await writeFile(file, PLAN)
    const reply = await setLinkMode(
      { planFile: file, from: 'a', to: 'b', mode: 'after-task' },
      project,
      async () => false
    )
    expect(reply).toEqual({ ok: true, changed: true })
    expect(await readFile(file, 'utf8')).toBe(PLAN.replace('after-output', 'after-task'))
  })

  it('refuses a sealed plan and leaves the file unchanged', async () => {
    const file = join(project, 'plan.yaml')
    await writeFile(file, PLAN)
    const reply = await setLinkMode(
      { planFile: file, from: 'a', to: 'b', mode: 'after-task' },
      project,
      async (planId) => planId === 'demo'
    )
    expect(reply.ok).toBe(false)
    if (!reply.ok) {
      expect(reply.error).toBe('plan_sealed')
    }
    expect(await readFile(file, 'utf8')).toBe(PLAN)
  })

  it.each([['dotdot'], ['absolute']])('refuses a %s path outside the project', async (kind) => {
    const planFile = kind === 'dotdot' ? join(project, '..', 'outside.yaml') : outside
    const reply = await setLinkMode({ planFile, from: 'a', to: 'b', mode: 'after-task' }, project)
    expect(reply.ok).toBe(false)
    if (!reply.ok) {
      expect(reply.error).toBe('outside_project')
    }
    expect(await readFile(outside, 'utf8')).toBe(PLAN)
  })
})
