// [new] Case 1: step model parse/serialize round-trip. Cases marked [guard] keep the GUI guard kind.
import { describe, expect, it } from 'vitest'
import type { StepDefinition } from '../../../../../shared/planner/planner-types'
import {
  emptyStep,
  fromStep,
  resolveRequired,
  stepProblems,
  toStepYaml,
  type Names,
  type StepDraft,
  qualified
} from './step-model'

const specify: StepDefinition = {
  id: 'specify',
  version: 1,
  kind: 'task',
  description: 'Turn the request into a specification: constraints, scope and checks.',
  prompt: "Load the sdd-workflow skill and write the specification.\n\nKeep the user's wording.\n",
  inputs: ['request', 'acceptance_criteria'],
  outputs: ['specification'],
  writes: [],
  reads_forbidden: [],
  requires: { skills: ['sdd-workflow'], agents: [], tools: ['uv'] },
  optional: [
    {
      kind: 'skill',
      name: 'noesis',
      use: "Run `noesis search` on the request's topics: apply prior decisions.",
      otherwise: 'Search the repository and its docs.'
    }
  ],
  params: {
    depth: { default: 'normal', description: 'How deep to search: quick, normal or deep.' }
  },
  done_when: ['each acceptance criterion maps to a verification', 'out-of-scope items are listed'],
  profile: null
}

describe('step draft', () => {
  it('round-trips a step through the form', () => {
    const d = fromStep(specify)
    expect(d).toMatchObject({ tools: ['uv'], params: [{ name: 'depth', default: 'normal' }] })
    expect(stepProblems(d)).toEqual([])
  })

  it('adds a required skill or agent the prompt does not mention to the prompt', () => {
    const d = fromStep({
      ...specify,
      requires: {
        skills: ['sdd-workflow', 'grilling'],
        agents: ['python-suite:test-writer'],
        tools: []
      }
    })
    expect(d.prompt).toBe(
      "Load the sdd-workflow skill and write the specification.\n\nKeep the user's wording.\n\nUse /sdd-workflow, /grilling and @python-suite:test-writer.\n"
    )
    expect(resolveRequired(d, null).required).toEqual({
      skills: ['sdd-workflow', 'grilling'],
      agents: ['python-suite:test-writer']
    })
  })

  it('leaves a prompt that already mentions what is required as it is', () => {
    const prompt = 'Load /sdd-workflow and ask @reviewer.\n'
    expect(
      fromStep({ ...specify, prompt, requires: { skills: ['sdd-workflow'], agents: ['reviewer'] } })
        .prompt
    ).toBe(prompt)
  })

  it('requires what the prompt mentions, less the optional ones', () => {
    const d: StepDraft = {
      ...emptyStep(),
      prompt: 'Load /sdd-workflow. If /noesis is there, search it. Ask @reviewer.',
      optional: [{ kind: 'skill', name: 'noesis', use: 'search', otherwise: '' }]
    }
    expect(resolveRequired(d, null).required).toEqual({
      skills: ['sdd-workflow'],
      agents: ['reviewer']
    })
    expect(toStepYaml(d, null)).toContain(
      'requires:\n  skills:\n  - sdd-workflow\n  agents:\n  - reviewer\n'
    )
    expect(stepProblems({ ...d, id: 'x', description: 'x', doneWhen: ['x'] })).toEqual([])
  })

  it('writes optional tools with their fallback', () => {
    const yaml = toStepYaml(fromStep(specify), null)
    expect(yaml).toContain(
      'optional:\n- skill: noesis\n  use: "Run `noesis search` on the request\'s topics: apply prior decisions."\n  otherwise: "Search the repository and its docs."'
    )
    expect(yaml).toContain('requires:\n  skills:\n  - sdd-workflow\n  tools:\n  - uv')
    expect(yaml).toContain(
      "prompt: |\n  Load the sdd-workflow skill and write the specification.\n\n  Keep the user's wording."
    )
  })

  it('finds what a form can see, as stable keys', () => {
    const d: StepDraft = {
      ...emptyStep(),
      id: 'Bad',
      optional: [{ kind: 'skill', name: 'x', use: '', otherwise: '' }]
    }
    const problems = stepProblems(d)
    expect(problems).toHaveLength(5)
    expect(problems.every((p) => p.startsWith('planner.steps.problem.'))).toBe(true)
    expect(problems[0]).toBe('planner.steps.problem.id')
  })
})

const none: Names = { skills: [], agents: [] }
const draft = (prompt: string, extra: Partial<StepDraft> = {}): StepDraft => ({
  ...emptyStep(),
  id: 'x',
  description: 'x',
  doneWhen: ['x'],
  prompt,
  ...extra
})

// Test designs D1-D6, D14 (new; D5 guard): only installed skills and agents become required.
describe('required skills and agents with the installed catalogue', () => {
  const prompt = 'Load /docx, write to /tmp. Ask @reviewer and @ghost.'
  const cat: Names = { skills: ['docx'], agents: ['reviewer'] }

  // D1 [new] case 1
  it('requires installed mentions and ignores the others', () => {
    expect(resolveRequired(draft(prompt), cat)).toEqual({
      required: { skills: ['docx'], agents: ['reviewer'] },
      notInstalled: none,
      ignored: { skills: ['tmp'], agents: ['ghost'] }
    })
  })

  // D2 [new] case 1
  it('writes only installed mentions to requires', () => {
    const yaml = toStepYaml(draft(prompt), cat)
    expect(yaml).toContain('requires:\n  skills:\n  - docx\n  agents:\n  - reviewer\n')
    expect(yaml).not.toContain('- tmp')
    expect(yaml).not.toContain('- ghost')
  })

  // D3 [new] case 2
  it('keeps a requirement of the step file that is not installed here', () => {
    const d = fromStep({
      ...specify,
      requires: { skills: ['sdd-workflow', 'grilling'], agents: [], tools: [] }
    })
    expect(d.fileRequires).toEqual({ skills: ['sdd-workflow', 'grilling'], agents: [] })
    const report = resolveRequired(d, { skills: ['sdd-workflow'], agents: [] })
    expect(report.required.skills).toEqual(['sdd-workflow', 'grilling'])
    expect(report.notInstalled.skills).toEqual(['grilling'])
    expect(report.ignored).toEqual(none)
    expect(toStepYaml(d, { skills: ['sdd-workflow'], agents: [] })).toContain('  - grilling')
  })

  // D4 [new] case 3
  it('requires every mention when the catalogue is unknown', () => {
    expect(resolveRequired(draft(prompt), null)).toEqual({
      required: { skills: ['docx', 'tmp'], agents: ['reviewer', 'ghost'] },
      notInstalled: none,
      ignored: none
    })
  })

  // D5 [guard] case 4
  it('does not require an installed optional skill the prompt mentions', () => {
    const d = draft('Load /docx. If /noesis is there, search it.', {
      optional: [{ kind: 'skill', name: 'noesis', use: 'search', otherwise: '' }]
    })
    const report = resolveRequired(d, { skills: ['docx', 'noesis'], agents: [] })
    expect(report.required.skills).toEqual(['docx'])
    expect(report.ignored.skills).toEqual([])
  })

  // D6 [new] case 5
  it('finds the plugin item a bare name stands for', () => {
    expect(qualified('tdd', ['suite:tdd', 'suite:other-tdd', 'tdd-x'])).toEqual(['suite:tdd'])
    expect(qualified('suite:tdd', ['suite:tdd'])).toEqual([])
    expect(qualified('tdd')).toEqual([])
  })

  it('matches plugin names whole', () => {
    const report = resolveRequired(
      draft('Ask @python-suite:test-writer and @python-suite:other.'),
      {
        skills: ['docx', 'sdd-workflow'],
        agents: ['reviewer', 'python-suite:test-writer']
      }
    )
    expect(report.required.agents).toEqual(['python-suite:test-writer'])
    expect(report.ignored.agents).toEqual(['python-suite:other'])
  })

  // D14 [new] review #4
  it('lets optional win over the step file and forgets unmentioned file requirements', () => {
    const d = draft('/noesis /grilling', {
      optional: [{ kind: 'skill', name: ' noesis ', use: 'search', otherwise: '' }],
      fileRequires: { skills: ['noesis', 'grilling', 'gone'], agents: [] }
    })
    expect(resolveRequired(d, none)).toEqual({
      required: { skills: ['grilling'], agents: [] },
      notInstalled: { skills: ['grilling'], agents: [] },
      ignored: none
    })
  })

  // review #9 (partial): the step file reads the same whether the catalogue is known or not, so
  // the dirty check does not flip when it arrives for a step whose mentions are all required.
  it('writes the same file for an opened step with or without the catalogue', () => {
    const d = fromStep({
      ...specify,
      requires: { skills: ['sdd-workflow'], agents: ['reviewer'], tools: ['uv'] }
    })
    expect(toStepYaml(d, none)).toBe(toStepYaml(d, null))
  })

  it('starts a new step with no file requirements', () => {
    expect(emptyStep().fileRequires).toEqual(none)
  })
})

/** The `worker:` line the editor writes in flow style, read as a value (its scalars are JSON strings). */
function workerIn(yaml: string): Record<string, string> | null {
  const line = /^\s*(?:.*[{,]\s*)?worker:\s*\{([^}]*)\}/m.exec(yaml)
  if (!line) {
    return null
  }
  return Object.fromEntries(
    [...line[1].matchAll(/(\w+):\s*("(?:[^"\\]|\\.)*")/g)].map((m) => [
      m[1],
      String(JSON.parse(m[2]))
    ])
  )
}

// Task dispatch-model-flag, test design I-4: a worker names a model, not an agent.
describe('role, variant and worker', () => {
  const late: StepDefinition = {
    ...specify,
    id: 'write-code-py',
    requires: undefined,
    optional: [],
    params: {},
    implements: 'write-code',
    variant: 'python',
    worker: { model: 'claude-sonnet-5-5', effort: 'high' }
  }

  it('[new] round-trips worker {model, effort}', () => {
    const draft = fromStep(late)
    expect(draft).toMatchObject({ model: 'claude-sonnet-5-5', effort: 'high' })
    expect(draft).not.toHaveProperty('agent')
    const yaml = toStepYaml(draft, null)
    expect(yaml).toContain('implements: write-code\nvariant: python')
    expect(workerIn(yaml)).toEqual({ model: 'claude-sonnet-5-5', effort: 'high' })
  })

  it('[new] leaves out a blank model or effort, and the whole worker when both are blank', () => {
    const model = (worker: StepDefinition['worker']) =>
      workerIn(toStepYaml(fromStep({ ...late, worker }), null))
    expect(model({ model: 'claude-opus-5-5' })).toEqual({ model: 'claude-opus-5-5' })
    expect(model({ effort: 'low' })).toEqual({ effort: 'low' })
    expect(model(null)).toBeNull()
    expect(emptyStep()).toMatchObject({ model: '', effort: '' })
  })

  it('[guard] wants role and variant together', () => {
    expect(stepProblems({ ...fromStep(late), variant: '' })).toHaveLength(1)
    expect(stepProblems({ ...fromStep(late), implements: '', variant: '' })).toEqual([])
    expect(stepProblems(fromStep(late))).toEqual([])
  })
})
