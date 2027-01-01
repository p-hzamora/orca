import { describe, expect, it } from 'vitest'
import {
  classifyPlanDeleteRefusal,
  parsePlanDeletePreview,
  parsePlanDeleteResult
} from './plan-delete'
import type { CliError } from './planner-types'

// Kind: new. Fixtures are real `plan delete --json` output (orca-planner 0.3.0).
const dryRun: CliError = {
  code: 'confirmation_required',
  message:
    'Dry run, nothing was removed: deleting plan demo would remove 2 task(s), 0 link(s), 3 evidence file(s), 1 pin(s) and 4 run record(s).',
  metadata: {
    plan_id: 'demo',
    tasks: 2,
    links: 0,
    evidence_files: 3,
    pins: 1,
    runs: 4,
    receipt: false
  }
}

const counts = {
  planId: 'demo',
  tasks: 2,
  links: 0,
  evidenceFiles: 3,
  pins: 1,
  runs: 4,
  receipt: false
}

describe('parsePlanDeletePreview [new]', () => {
  it('reads the dry run counts', () => {
    expect(parsePlanDeletePreview(dryRun)).toEqual(counts)
  })

  it('returns null for another error code', () => {
    expect(parsePlanDeletePreview({ ...dryRun, code: 'plan_unfinished' })).toBeNull()
  })

  it('returns null when a count is not a number', () => {
    const bad = { ...dryRun, metadata: { ...dryRun.metadata, tasks: ['t-abc'] } }
    expect(parsePlanDeletePreview(bad)).toBeNull()
  })

  it('returns null without metadata', () => {
    expect(parsePlanDeletePreview({ code: 'confirmation_required', message: 'm' })).toBeNull()
  })
})

describe('parsePlanDeleteResult [new]', () => {
  it('reads the counts of a deleted plan', () => {
    const value = {
      plan_id: 'demo',
      tasks: 2,
      links: 0,
      evidence_files: 3,
      pins: 1,
      runs: 4,
      receipt: false,
      outcome: 'deleted'
    }
    expect(parsePlanDeleteResult(value)).toEqual(counts)
  })

  it.each([
    ['null', null],
    ['another outcome', { plan_id: 'demo', tasks: 2, outcome: 'kept' }],
    ['missing counts', { plan_id: 'demo', outcome: 'deleted' }]
  ])('returns null for %s', (_name, value) => {
    expect(parsePlanDeleteResult(value)).toBeNull()
  })
})

describe('classifyPlanDeleteRefusal [new]', () => {
  const message =
    "Plan 'demo' has unfinished tasks ['t-abc', 't-def']; deleting it would drop work in progress."

  it.each(['plan_unfinished', 'plan_finished', 'plan_bound'] as const)(
    'offers force for %s and keeps the message verbatim',
    (code) => {
      const error: CliError = { code, message, metadata: { plan_id: 'demo', tasks: ['t-abc'] } }
      expect(classifyPlanDeleteRefusal(error)).toEqual({ kind: 'forceable', code, message })
    }
  )

  it('never offers force for a claimed step', () => {
    const refusal = classifyPlanDeleteRefusal({ code: 'plan_step_active', message: 'claimed' })
    expect(refusal).toEqual({ kind: 'blocked', code: 'plan_step_active', message: 'claimed' })
  })

  it('never offers force for an unknown plan', () => {
    const refusal = classifyPlanDeleteRefusal({ code: 'unknown_plan', message: 'gone' })
    expect(refusal).toEqual({ kind: 'unknown', code: 'unknown_plan', message: 'gone' })
  })

  it('never offers force for any other code', () => {
    const refusal = classifyPlanDeleteRefusal({ code: 'store_error', message: 'boom' })
    expect(refusal).toEqual({ kind: 'other', code: 'store_error', message: 'boom' })
  })
})
