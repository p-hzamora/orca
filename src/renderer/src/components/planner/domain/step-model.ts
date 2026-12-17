/**
 * A step being edited in the steps manager, and the step file the CLI reads
 * (`step create|edit ID --from FILE`). The CLI is the judge: `step validate` checks the file,
 * these checks only catch what a form can see before a round trip.
 *
 * Required skills and agents are not form fields: they are the `/skill` and `@agent` mentions in
 * the prompt, less the ones listed as optional.
 */
import { extractMentions } from '../mentions/model/query'
import type {
  Catalog,
  Kind,
  OptionalTool,
  Profile,
  StepDefinition,
  ToolKind
} from '../../../../../shared/planner/planner-types'

export type Names = { skills: string[]; agents: string[] }

export type Param = { name: string; default: string; description: string }

export type StepDraft = {
  id: string
  kind: Kind
  profile: Profile | null
  description: string
  prompt: string
  inputs: string[]
  outputs: string[]
  writes: string[]
  readsForbidden: string[]
  tools: string[]
  optional: OptionalTool[]
  params: Param[]
  doneWhen: string[]
  /** The skills and agents the step file listed when it was opened; a mention of one that is not installed stays required. */
  fileRequires: Names
  /** The worker suggestion; '' leaves the key out. */
  model: string
  effort: string
  /** The role this step implements and its variant key; both or neither. */
  implements: string
  variant: string
}

export const STEP_ID = /^[a-z][a-z0-9-]{0,63}$/
export const ARTIFACT = /^[a-z][a-z0-9_]{0,63}$/
export const TOOL_KINDS: ToolKind[] = ['skill', 'agent', 'tool']
export const KIND_VALUES: Kind[] = ['task', 'decision', 'approval']
export const PROFILE_VALUES: Profile[] = ['research', 'review', 'verify']

export function emptyStep(kind: Kind = 'task'): StepDraft {
  return {
    id: '',
    kind,
    profile: null,
    description: '',
    prompt: '',
    inputs: [],
    outputs: [],
    writes: [],
    readsForbidden: [],
    tools: [],
    optional: [],
    params: [],
    doneWhen: kind === 'task' ? [''] : [],
    fileRequires: { skills: [], agents: [] },
    model: '',
    effort: '',
    implements: '',
    variant: ''
  }
}

/** "a", "a and b", "a, b and c". */
function sentence(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

/**
 * The prompt, with a closing `Use /a and @b.` line for each required skill or agent it does not
 * mention yet, so the prompt alone carries what the step requires.
 */
function withRequired(prompt: string, skills: string[], agents: string[]): string {
  const said = extractMentions(prompt)
  const missing = [
    ...skills.filter((s) => !said.skills.includes(s)).map((s) => `/${s}`),
    ...agents.filter((a) => !said.agents.includes(a)).map((a) => `@${a}`)
  ]
  if (!missing.length) {
    return prompt
  }
  const body = prompt.replace(/\s+$/, '')
  return `${body}${body ? '\n\n' : ''}Use ${sentence(missing)}.\n`
}

export type RequiredReport = { required: Names; notInstalled: Names; ignored: Names }

/**
 * The skills and agents the step requires: the prompt's mentions, less the optional ones. With the
 * installed names known, a mention that is not installed counts only if the step file listed it.
 * A null catalogue is unknown (loading or unavailable): every mention is required.
 */
export function resolveRequired(
  d: Pick<StepDraft, 'prompt' | 'optional' | 'fileRequires'>,
  catalogue: Names | null
): RequiredReport {
  const mentions = extractMentions(d.prompt)
  const report: RequiredReport = {
    required: { skills: [], agents: [] },
    notInstalled: { skills: [], agents: [] },
    ignored: { skills: [], agents: [] }
  }
  for (const [key, kind] of [
    ['skills', 'skill'],
    ['agents', 'agent']
  ] as const) {
    const optional = d.optional.filter((t) => t.kind === kind).map((t) => t.name.trim())
    for (const name of mentions[key]) {
      if (optional.includes(name)) {
        continue
      }
      if (!catalogue || catalogue[key].includes(name)) {
        report.required[key].push(name)
      } else if (d.fileRequires[key].includes(name)) {
        report.required[key].push(name)
        report.notInstalled[key].push(name)
      } else {
        report.ignored[key].push(name)
      }
    }
  }
  return report
}

/** The plugin items a bare name stands for: `tdd` is installed as `suite:tdd`. */
export function qualified(name: string, installed: string[] = []): string[] {
  return name.includes(':') ? [] : installed.filter((i) => i.endsWith(`:${name}`))
}

/** The installed item names per kind, in catalogue order. */
export function catalogueNames(c: Catalog): Names {
  return { skills: c.skills.map((i) => i.name), agents: c.agents.map((i) => i.name) }
}

export function fromStep(step: StepDefinition): StepDraft {
  return {
    id: step.id,
    kind: step.kind,
    profile: step.profile ?? null,
    description: step.description,
    prompt: withRequired(
      step.prompt ?? '',
      step.requires?.skills ?? [],
      step.requires?.agents ?? []
    ),
    inputs: [...step.inputs],
    outputs: [...step.outputs],
    writes: [...(step.writes ?? [])],
    readsForbidden: [...(step.reads_forbidden ?? [])],
    tools: [...(step.requires?.tools ?? [])],
    optional: (step.optional ?? []).map((t) => ({ ...t })),
    params: Object.entries(step.params ?? {}).map(([name, p]) => ({
      name,
      default: p.default ?? '',
      description: p.description
    })),
    doneWhen: [...step.done_when],
    fileRequires: {
      skills: [...(step.requires?.skills ?? [])],
      agents: [...(step.requires?.agents ?? [])]
    },
    model: step.worker?.model ?? '',
    effort: step.worker?.effort ?? '',
    implements: step.implements ?? '',
    variant: step.variant ?? ''
  }
}

const clean = (values: string[]) => values.map((v) => v.trim()).filter(Boolean)

/** What the form can tell before asking the CLI: stable i18n keys, `#detail` after a key carries a name. */
export function stepProblems(d: StepDraft): string[] {
  const k = 'planner.steps.problem.'
  const found: string[] = []
  if (!STEP_ID.test(d.id)) {
    found.push(`${k}id`)
  }
  if (!d.description.trim()) {
    found.push(`${k}description`)
  }
  if (!d.prompt.trim()) {
    found.push(`${k}prompt`)
  }
  if (/\{\{|\{%/.test(d.prompt)) {
    found.push(`${k}placeholders`)
  }
  for (const [name, values] of [
    ['inputs', d.inputs],
    ['outputs', d.outputs]
  ] as const) {
    for (const v of clean(values)) {
      if (!ARTIFACT.test(v)) {
        found.push(`${k}${name}#${v}`)
      }
    }
  }
  const both = clean(d.inputs).filter((v) => clean(d.outputs).includes(v))
  if (both.length) {
    found.push(`${k}both#${both.join(', ')}`)
  }
  if (d.kind === 'task' && !clean(d.doneWhen).length) {
    found.push(`${k}doneWhen`)
  }
  if (d.profile && d.kind !== 'task') {
    found.push(`${k}profileKind`)
  }
  if ((d.profile === 'review' || d.profile === 'research') && clean(d.writes).length) {
    found.push(`${k}readOnly#${d.profile}`)
  }
  for (const t of d.optional) {
    if (!t.name.trim() || !t.use.trim()) {
      found.push(`${k}optional#${t.kind}`)
    }
    if (t.kind === 'tool' && t.name.trim() && clean(d.tools).includes(t.name.trim())) {
      found.push(`${k}optionalDup#${t.name}`)
    }
  }
  if (d.kind === 'task' && !d.implements.trim() !== !d.variant.trim()) {
    found.push(`${k}rolePair`)
  }
  for (const [name, v] of [
    ['role', d.implements],
    ['variant', d.variant]
  ]) {
    if (d.kind === 'task' && v.trim() && !/^[a-z][a-z0-9-]*$/.test(v.trim())) {
      found.push(`${k}${name}Format`)
    }
  }
  for (const p of d.params) {
    if (!ARTIFACT.test(p.name)) {
      found.push(`${k}param#${p.name}`)
    }
  }
  return found
}

/** A YAML scalar: plain when it reads back the same, otherwise JSON-quoted (valid YAML). */
function scalar(value: string): string {
  return /^[A-Za-z0-9][A-Za-z0-9 _./@:*-]*$/.test(value) &&
    !/^(true|false|yes|no|null|on|off|~)$/i.test(value) &&
    !/: /.test(value)
    ? value
    : JSON.stringify(value)
}

function list(key: string, values: string[], indent = ''): string[] {
  const kept = clean(values)
  return kept.length ? [`${indent}${key}:`, ...kept.map((v) => `${indent}- ${scalar(v)}`)] : []
}

function block(key: string, text: string, indent = ''): string[] {
  const body = text.replace(/\s+$/, '')
  return [`${indent}${key}: |`, ...body.split('\n').map((l) => (l ? `${indent}  ${l}` : ''))]
}

/** The step file, in the layout `step show` uses. */
export function toStepYaml(d: StepDraft, catalogue: Names | null): string {
  const lines = [`id: ${d.id}`, `kind: ${d.kind}`]
  if (d.kind === 'task' && d.profile) {
    lines.push(`profile: ${d.profile}`)
  }
  if (d.kind === 'task' && d.implements.trim()) {
    lines.push(`implements: ${scalar(d.implements.trim())}`)
  }
  if (d.kind === 'task' && d.variant.trim()) {
    lines.push(`variant: ${scalar(d.variant.trim())}`)
  }
  const worker = (
    [
      ['model', d.model],
      ['effort', d.effort]
    ] as const
  ).filter(([, v]) => v.trim())
  if (worker.length) {
    lines.push(
      `worker: {${worker.map(([k, v]) => `${k}: ${JSON.stringify(v.trim())}`).join(', ')}}`
    )
  }
  lines.push(`description: ${scalar(d.description.trim())}`)
  lines.push(...list('inputs', d.inputs), ...list('outputs', d.outputs))
  lines.push(...list('writes', d.writes), ...list('reads_forbidden', d.readsForbidden))
  const { skills, agents } = resolveRequired(d, catalogue).required
  const requires = [
    ...list('skills', skills, '  '),
    ...list('agents', agents, '  '),
    ...list('tools', d.tools, '  ')
  ]
  if (requires.length) {
    lines.push('requires:', ...requires)
  }
  const optional = d.optional.filter((t) => t.name.trim() || t.use.trim())
  if (optional.length) {
    lines.push('optional:')
    for (const t of optional) {
      lines.push(`- ${t.kind}: ${scalar(t.name.trim())}`, `  use: ${JSON.stringify(t.use.trim())}`)
      if (t.otherwise.trim()) {
        lines.push(`  otherwise: ${JSON.stringify(t.otherwise.trim())}`)
      }
    }
  }
  if (d.params.length) {
    lines.push('params:')
    for (const p of d.params) {
      lines.push(
        `  ${p.name}: {default: ${p.default === '' ? 'null' : JSON.stringify(p.default)}, description: ${JSON.stringify(p.description)}}`
      )
    }
  }
  lines.push(...block('prompt', d.prompt))
  lines.push(...list('done_when', d.doneWhen))
  return `${lines.join('\n')}\n`
}
