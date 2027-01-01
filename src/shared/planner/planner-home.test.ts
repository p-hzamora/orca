import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { plannerHomeEnv } from './planner-home'

describe('plannerHomeEnv', () => {
  let root: string
  let userData: string
  let legacy: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'planner-home-'))
    userData = join(root, 'orca')
    legacy = join(root, '.orca-planner')
    await mkdir(userData)
    await mkdir(join(legacy, 'steps'), { recursive: true })
    await writeFile(join(legacy, 'steps', 'a@1.yaml'), 'old')
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('copies the old store once and never overwrites later edits', async () => {
    const target = join(userData, 'planner')
    expect(await plannerHomeEnv(userData, {}, legacy)).toEqual({
      ORCA_PLANNER_CENTRAL: '1',
      ORCA_PLANNER_HOME: target
    })
    await writeFile(join(target, 'steps', 'a@1.yaml'), 'edited')

    await plannerHomeEnv(userData, {}, legacy)

    expect(await readFile(join(target, 'steps', 'a@1.yaml'), 'utf8')).toBe('edited')
    expect(await readFile(join(legacy, 'steps', 'a@1.yaml'), 'utf8')).toBe('old')
  })

  it('keeps the old store when it cannot be copied', async () => {
    const blocker = join(root, 'file')
    await writeFile(blocker, '')

    expect(await plannerHomeEnv(blocker, {}, legacy)).toEqual({
      ORCA_PLANNER_CENTRAL: '1',
      ORCA_PLANNER_HOME: legacy
    })
  })
})
