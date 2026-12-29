/** The editor's writes to the Workflow store, run through the orca-planner CLI. Plain async functions: no component holds a try/finally. */
import type { CliError, WorkflowShow } from '#shared/planner/planner-types'
import { run, toCliError } from '../../lib/planner-client'
import { problems, toYaml, type Draft } from './model'

export type Issue = { node: string | null; message: string }

export type ValidateResult = { ok: true } | { ok: false; error: CliError; issues: Issue[] }

export type Scope = 'project' | 'user'

type CliIssue = { node: string | null; message: string }

/** `workflow validate` on the draft as YAML. `quiet` keeps automatic checks out of the developer log. */
export async function validateDraft(draft: Draft, quiet: boolean): Promise<ValidateResult> {
  return run(['workflow', 'validate', `@file:${draft.id}.yaml`], {
    files: { [`${draft.id}.yaml`]: toYaml(draft) },
    quiet
  }).then(
    (): ValidateResult => ({ ok: true }),
    (error: unknown): ValidateResult => {
      const cli = toCliError(error)
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the CLI puts its issue list in error metadata.
      const listed = (cli.metadata?.errors as CliIssue[] | undefined) ?? []
      const issues = listed.length ? listed : [{ node: null, message: cli.message }]
      return { ok: false, error: cli, issues }
    }
  )
}

/** Local checks and the CLI's, in one list. */
export function allIssues(draft: Draft, found: Issue[]): Issue[] {
  const local = problems(draft)
  return [...found, ...local.filter((l) => !found.some((f) => f.message === l.message))]
}

/** `workflow create` for a new ID; otherwise over the opened version, or as the next one. */
export function saveWorkflow(
  draft: Draft,
  to: { known: boolean; version: number | undefined; scope: Scope; newVersion?: boolean }
): Promise<WorkflowShow> {
  // Without the version the CLI takes the latest, which is not always the one on screen.
  const ref = to.known && to.version !== undefined ? `${draft.id}@${to.version}` : draft.id
  const args = ['workflow', to.known ? 'edit' : 'create', ref, '--from', `@file:${draft.id}.yaml`]
  if (to.known && to.newVersion) {
    args.push('--new-version')
  }
  if (to.scope === 'user') {
    args.push('--user')
  }
  return run<WorkflowShow>([...args, '--yes'], { files: { [`${draft.id}.yaml`]: toYaml(draft) } })
}

export function deleteWorkflow(id: string, scope: Scope): Promise<unknown> {
  return run(['workflow', 'delete', id, '--yes', ...(scope === 'user' ? ['--user'] : [])])
}
