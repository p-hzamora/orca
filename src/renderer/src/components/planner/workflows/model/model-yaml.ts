/** The editor's own checks of a draft, and the YAML file the CLI reads. */
import { translate } from '@/i18n/i18n'
import type { IncompleteStep } from '../../../../../../shared/planner/planner-types'
import { backEdges, cleanLabel, onCycle, shape } from './model-graph'
import { isGate, NODE_ID, roleOf, type Draft } from './model-types'

/**
 * Problems the editor can see before asking the CLI; `workflow validate` checks the rest.
 * `incomplete` (from `workflow show`) flags placeholder steps whose prompt is still empty.
 */
export function problems(
  draft: Draft,
  incomplete: IncompleteStep[] = []
): { node: string | null; message: string }[] {
  const found: { node: string | null; message: string }[] = []
  const add = (node: string | null, message: string): void => void found.push({ node, message })
  if (!NODE_ID.test(draft.id)) {
    add(
      null,
      translate('planner.workflows.problem.id', 'The workflow ID must match [a-z][a-z0-9_-]*.')
    )
  }
  if (!draft.nodes.length) {
    add(null, translate('planner.workflows.problem.empty', 'Add at least one step.'))
  }
  const cycle = onCycle(draft)
  const back = backEdges(draft)
  for (const n of draft.nodes) {
    const v = { value0: n.label, value1: draft.id }
    const linked = draft.edges.some((e) => e.source === n.id || e.target === n.id)
    if (!linked && draft.nodes.length > 1) {
      add(n.id, translate('planner.workflows.problem.unlinked', '{{value0}} is not connected.', v))
    }
    if (roleOf(n.uses) !== null && !n.variant) {
      add(
        n.id,
        translate(
          'planner.workflows.problem.variant',
          '{{value0}} needs a variant for its role.',
          v
        )
      )
    }
    if (n.resolve === '') {
      add(
        n.id,
        translate('planner.workflows.problem.resolve', '{{value0}} needs its resolve rule.', v)
      )
    }
    if (cycle.has(n.id)) {
      add(
        n.id,
        translate(
          'planner.workflows.problem.cycle',
          '{{value0}} is in a cycle: only a labelled decision or approval branch can loop back.',
          v
        )
      )
    }
    if (
      n.resolve &&
      draft.edges.some((x) => x.source === n.id && back.has(`${x.source}->${x.target}`))
    ) {
      add(
        n.id,
        translate(
          'planner.workflows.problem.ruleLoop',
          '{{value0}} loops back, so a person or an agent must decide it, not a rule.',
          v
        )
      )
    }
    if (n.resolve && n.by) {
      add(
        n.id,
        translate(
          'planner.workflows.problem.twoDeciders',
          '{{value0}} has a rule and a decider; keep one.',
          v
        )
      )
    }
    if (n.kind === 'workflow' && n.uses.startsWith(`workflow:${draft.id}@`)) {
      add(
        n.id,
        translate(
          'planner.workflows.problem.self',
          '{{value0}} uses {{value1}} itself: a workflow cannot run inside itself.',
          v
        )
      )
    }
    if (
      n.kind === 'decision' &&
      !n.resolve &&
      draft.edges.filter((e) => e.source === n.id).length < 2
    ) {
      add(
        n.id,
        translate(
          'planner.workflows.problem.branches',
          '{{value0}} needs at least two branches.',
          v
        )
      )
    }
  }
  for (const gap of incomplete) {
    const label = draft.nodes.find((n) => n.id === gap.node)?.label ?? gap.node
    add(
      gap.node,
      translate(
        'planner.workflows.problem.noPrompt',
        '{{value0}} has no prompt yet: fill it in the Inspector',
        {
          value0: label
        }
      )
    )
  }
  return found
}

const scalar = (v: string) => JSON.stringify(v)

function mapping(values: Record<string, string>): string {
  return `{${Object.entries(values)
    .map(([k, v]) => `${/^[\w-]+$/.test(k) ? k : scalar(k)}: ${scalar(v)}`)
    .join(', ')}}`
}

export function toYaml(draft: Draft): string {
  const out = [`id: ${draft.id}`, `description: ${scalar(draft.description)}`]
  const params = Object.entries(draft.params)
  if (params.length) {
    out.push('params:')
    for (const [name, p] of params) {
      out.push(`  ${name}:`, `    type: ${p.type}`)
      if (p.default != null) {
        out.push(`    default: ${scalar(String(p.default))}`)
      }
      if (p.description) {
        out.push(`    description: ${scalar(p.description)}`)
      }
      if (p.values?.length) {
        out.push(`    values: [${p.values.map(scalar).join(', ')}]`)
      }
    }
  }
  for (const key of ['inputs', 'outputs'] as const) {
    const names = draft[key]
    if (names?.length) {
      out.push(`${key}: [${names.map(scalar).join(', ')}]`)
    }
  }
  out.push('diagram: |', '  flowchart TD')
  const drawn = new Set<string>()
  for (const e of draft.edges) {
    const a = draft.nodes.find((n) => n.id === e.source)
    const b = draft.nodes.find((n) => n.id === e.target)
    if (!a || !b) {
      continue
    }
    const left = drawn.has(a.id) ? a.id : `${a.id}${shape(a)}`
    const right = drawn.has(b.id) ? b.id : `${b.id}${shape(b)}`
    drawn.add(a.id).add(b.id)
    const arrow = isGate(a.kind) && e.label ? ` -->|${cleanLabel(e.label)}| ` : ' --> '
    out.push(`    ${left}${arrow}${right}`)
  }
  for (const n of draft.nodes) {
    if (!drawn.has(n.id)) {
      out.push(`    ${n.id}${shape(n)}`)
    }
  }
  out.push('nodes:')
  for (const n of draft.nodes) {
    const fields = [`uses: ${/^[\w.:@-]+$/.test(n.uses) ? n.uses : scalar(n.uses)}`]
    if (roleOf(n.uses) !== null && n.variant) {
      fields.push(`variant: ${/^[\w.-]+$/.test(n.variant) ? n.variant : scalar(n.variant)}`)
    }
    if (Object.keys(n.with).length) {
      fields.push(`with: ${mapping(n.with)}`)
    }
    // A sub-workflow node takes only `uses`, `with` and `outputs`.
    if (n.kind === 'workflow') {
      const outputs = Object.fromEntries(
        Object.entries(n.outputs).filter(([k, v]) => v.trim() && v !== k)
      )
      if (Object.keys(outputs).length) {
        fields.push(`outputs: ${mapping(outputs)}`)
      }
      out.push(`  ${n.id}: {${fields.join(', ')}}`)
      continue
    }
    const worker = Object.fromEntries(
      Object.entries(n.worker ?? {}).filter((e): e is [string, string] => !!e[1]?.trim())
    )
    if (Object.keys(worker).length) {
      fields.push(`worker: ${mapping(worker)}`)
    }
    if (n.resolve) {
      fields.push(`resolve: ${scalar(n.resolve)}`)
    } else if (n.kind === 'decision' && n.by === 'agent') {
      fields.push('by: agent')
    }
    const labels = new Set(
      draft.edges
        .filter((e) => e.source === n.id)
        .map((e) => e.label ?? (n.kind === 'approval' ? 'approved' : ''))
    )
    const when = Object.fromEntries(
      Object.entries(n.when).filter(([k, v]) => labels.has(k) && v.trim())
    )
    if (Object.keys(when).length) {
      fields.push(`when: ${mapping(when)}`)
    }
    if (n.maxLoops != null) {
      fields.push(`max_loops: ${n.maxLoops}`)
    }
    out.push(`  ${n.id}: {${fields.join(', ')}}`)
  }
  return `${out.join('\n')}\n`
}
