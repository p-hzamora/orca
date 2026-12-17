import { describe, expect, it } from 'vitest'
import type { Plan, TaskSummary } from '../../../../../shared/planner/planner-types'
import { planCards } from './plan-board'

const summary = (id: string, ready: string[]): TaskSummary => ({
  id,
  request: id,
  hitl: false,
  workflow: 'feature',
  plan_id: 'p',
  next_step: 'build',
  sealed: true,
  statuses: { pending: 1 },
  ready,
  waiting: []
})

describe('planCards', () => {
  it('holds a consumer the plan blocks even when task list calls its step ready', () => {
    const plan: Plan = {
      id: 'p',
      hitl: false,
      order: ['api', 'ui'],
      links: [{ from_task: 'api', to_task: 'ui', outputs: [], mode: 'after-task', metadata: {} }],
      tasks: {
        api: {
          next_step: 'build',
          workflow: 'feature',
          finished: false,
          ready: ['build'],
          steps: { build: { status: 'pending', blockers: [] } }
        },
        ui: {
          next_step: 'build',
          workflow: 'feature',
          finished: false,
          ready: [],
          steps: { build: { status: 'pending', blockers: ['api:build'] } }
        }
      },
      ready: ['api:build'],
      blocked: { 'ui:build': ['api:build'] },
      done: false,
      open: false,
      mermaid: ''
    }
    const cards = planCards(plan, [summary('api', ['build']), summary('ui', ['build'])])
    expect(cards.map((c) => [c.id, c.column, c.waitsFor])).toEqual([
      ['api', 'ready', []],
      ['ui', 'blocked', ['api']]
    ])
  })
})
