import { describe, expect, it } from 'vitest'
import { buildPlannerHandoffPrompt } from './planner-handoff-prompt'

// D8 [new]: the handoff targets the task's project in the central store, never a project-local store.
describe('buildPlannerHandoffPrompt', () => {
  it('[new] quotes the project folder and passes no --store', () => {
    const prompt = buildPlannerHandoffPrompt('do it', {
      projectFolder: "/tmp/it's a dir",
      planId: 'demo',
      hitl: false
    })

    expect(prompt).toContain("--project '/tmp/it'\\''s a dir'")
    expect(prompt).not.toContain('--store')
  })
})
