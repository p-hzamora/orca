import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { fromWorkflow, parseEdges, toYaml } from './model'

type Workflow = Parameters<typeof fromWorkflow>[0]
type WorkflowNode = Workflow['nodes'][string]
type RawNode = {
  uses: string
  variant?: string
  with?: Record<string, string>
  outputs?: Record<string, string>
  worker?: Record<string, string>
  resolve?: string
  by?: 'person' | 'agent'
  when?: Record<string, string>
  max_loops?: number
}
type Raw = {
  id: string
  description: string
  params?: Workflow['params']
  diagram: string
  nodes: Record<string, RawNode>
}

function kindOf(id: string, diagram: string): { kind: WorkflowNode['kind']; label: string } {
  const drawn = [
    { re: new RegExp(`\\b${id}\\(\\(([^)]*)\\)\\)`), kind: 'approval' },
    { re: new RegExp(`\\b${id}\\{([^}]*)\\}`), kind: 'decision' },
    { re: new RegExp(`\\b${id}\\[\\[([^\\]]*)\\]\\]`), kind: 'workflow' },
    { re: new RegExp(`\\b${id}\\[([^\\]]*)\\]`), kind: 'task' }
  ] as const
  for (const d of drawn) {
    const m = d.re.exec(diagram)
    if (m) {
      return { kind: d.kind, label: m[1] }
    }
  }
  return { kind: 'task', label: id }
}

function workflowOf(yaml: string): Workflow {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: fixture YAML is shaped like Raw.
  const raw = parse(yaml) as Raw
  const nodes: Workflow['nodes'] = {}
  for (const [id, n] of Object.entries(raw.nodes)) {
    const shape = kindOf(id, raw.diagram)
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fixture fills only the fields the model reads.
    nodes[id] = {
      kind: shape.kind,
      label: shape.label,
      uses: n.uses,
      with_params: n.with ?? {},
      resolve: n.resolve ?? null,
      by: n.by ?? null,
      when: n.when ?? {},
      max_loops: n.max_loops ?? null,
      outputs: n.outputs ?? {},
      worker: n.worker ?? null,
      variant: n.variant ?? null
    } as WorkflowNode
  }
  return {
    id: raw.id,
    version: 1,
    status: 'active',
    description: raw.description,
    params: raw.params ?? {},
    diagram: raw.diagram,
    nodes
  }
}

const SUBFLOW = `id: parent
description: "Runs a child workflow"
diagram: |
  flowchart TD
    intake[Intake] --> child[[Child flow]]
    child --> done[Done]
nodes:
  intake: {uses: intake@1}
  child: {uses: workflow:child@2, with: {mode: "fast"}, outputs: {report: "summary"}}
  done: {uses: done@1}
`

const LOOP = `id: looped
description: "Decision with a loop"
diagram: |
  flowchart TD
    build[Build] --> checks{Checks pass?}
    checks -->|pass| ship[Ship]
    checks -->|retry| build
nodes:
  build: {uses: build@1}
  checks: {uses: checks@1, by: agent, when: {retry: "Checks failed"}, max_loops: 2}
  ship: {uses: ship@1}
`

const ROLE = `id: role-demo
description: "Roles and workers"
params:
  mode:
    type: str
    default: "fast"
    values: ["fast", "safe"]
diagram: |
  flowchart TD
    task[Task] --> review[Review]
    review --> report[Report]
nodes:
  task: {uses: task@1}
  review: {uses: role:reviewer, variant: strict}
  report: {uses: report@1, worker: {agent: "claude", model: "sonnet"}}
`

describe('workflow model round-trip [new]', () => {
  it.each([
    ['sub-workflow', SUBFLOW],
    ['decision with loop and branch meaning', LOOP],
    ['role variant, worker override and str param', ROLE]
  ])('YAML -> graph -> YAML is unchanged: %s', (_name, yaml) => {
    expect(toYaml(fromWorkflow(workflowOf(yaml)))).toBe(yaml)
  })

  it('parseEdges keeps branch labels and chains [new]', () => {
    expect(parseEdges('flowchart TD\n  a[A] --> b[[B]] --> c{C}\n  c -->|yes| d[D]\n')).toEqual([
      { source: 'a', target: 'b', label: null },
      { source: 'b', target: 'c', label: null },
      { source: 'c', target: 'd', label: 'yes' }
    ])
  })
})
