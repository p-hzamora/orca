/** The editor's writes to the Workflow store, run through the orca-planner CLI. Plain async functions: no component holds a try/finally. */
import type { CliError, WorkflowShow } from '../../../../../../shared/planner/planner-types'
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

/** Save a new version (`workflow create` for a new id, `workflow edit` otherwise). */
export function saveWorkflow(draft: Draft, known: boolean, scope: Scope): Promise<WorkflowShow> {
  const args = ['workflow', known ? 'edit' : 'create', draft.id, '--from', `@file:${draft.id}.yaml`]
  if (scope === 'user') {
    args.push('--user')
  }
  return run<WorkflowShow>([...args, '--yes'], { files: { [`${draft.id}.yaml`]: toYaml(draft) } })
}

export function deleteWorkflow(id: string, scope: Scope): Promise<unknown> {
  return run(['workflow', 'delete', id, '--yes', ...(scope === 'user' ? ['--user'] : [])])
}
