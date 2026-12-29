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

  // D5 [new]: explicit env > settings.json storeFolder > <userData>/planner; invalid storeFolder ignored.
  it.each([
    ['env wins over storeFolder', { ORCA_PLANNER_HOME: '/env/plans' }, '/data/plans', '/env/plans'],
    ['storeFolder beats the default', {}, '/data/plans', '/data/plans'],
    ['relative storeFolder is ignored', {}, 'plans', 'DEFAULT'],
    ['multi-line storeFolder is ignored', {}, '/data/plans\n/etc', 'DEFAULT'],
    ['no storeFolder uses the default', {}, null, 'DEFAULT']
  ])('[new] %s', async (_name, env, storeFolder, expected) => {
    const target = join(userData, 'planner')
    await mkdir(target, { recursive: true })
    await writeFile(join(target, 'settings.json'), JSON.stringify({ storeFolder }))

    const result = await plannerHomeEnv(userData, env, join(root, 'no-legacy'))

    expect(result.ORCA_PLANNER_HOME).toBe(expected === 'DEFAULT' ? target : expected)
    // A chosen folder moves the plans only: workflows stay in the default home.
    expect(result.ORCA_PLANNER_WORKFLOW_HOME).toBe(expected === '/data/plans' ? target : undefined)
  })
})
