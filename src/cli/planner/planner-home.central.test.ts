import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as plannerHome from './planner-home'

type StorePath = (homeEnv: Record<string, string>, env?: NodeJS.ProcessEnv) => string | null

// Why: the helper is new; reading it off the module keeps the file compiling until it exists.
const plannerStorePath = (...args: Parameters<StorePath>): string | null =>
  (plannerHome as unknown as { plannerStorePath: StorePath }).plannerStorePath(...args)

describe('planner central store environment', () => {
  let userData: string

  beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'planner-home-'))
  })

  afterEach(async () => {
    await rm(userData, { recursive: true, force: true })
  })

  // Design 1.8, Kind: new.
  it.each([
    ['the default home', {}],
    ['a home from the environment', { ORCA_PLANNER_HOME: '/custom/planner' }]
  ])('tells the engine to go central with %s', async (_name, env) => {
    const homeEnv = await plannerHome.plannerHomeEnv(userData, env)

    expect(homeEnv.ORCA_PLANNER_CENTRAL).toBe('1')
    expect(homeEnv.ORCA_PLANNER_HOME).toBeTruthy()
  })

  // Design 1.8 (storePath equals the resolved central store), Kind: new.
  it.each([
    [
      'posix home',
      { ORCA_PLANNER_HOME: '/home/a/.config/orca/planner' },
      {},
      '/home/a/.config/orca/planner'
    ],
    [
      'windows home',
      { ORCA_PLANNER_HOME: 'C:\\Users\\a\\AppData\\Roaming\\orca\\planner' },
      {},
      'C:\\Users\\a\\AppData\\Roaming\\orca\\planner'
    ],
    [
      'user store wins over home',
      { ORCA_PLANNER_HOME: '/home/a/planner' },
      { ORCA_PLANNER_STORE: '/data/my-store' },
      '/data/my-store'
    ],
    ['no home and no store', {}, {}, null]
  ])('shows %s as the store path', (_name, homeEnv, env, expected) => {
    expect(plannerStorePath(homeEnv, env)).toBe(expected)
  })
})
