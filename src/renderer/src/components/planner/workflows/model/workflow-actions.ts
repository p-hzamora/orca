/** The editor's writes to the Workflow store, run through the orca-planner CLI. Plain async functions: no component holds a try/finally. */
import type { CliError, WorkflowShow } from '#shared/planner/planner-types'
import { run, toCliError } from '../../lib/planner-client'
import { fromWorkflow, problems, toYaml, type Draft } from './model'
import { WORKFLOW_PREFIX } from './subflow'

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

/** Saves a nested workflow's draft as `copyId` and moves only the `outer` version that runs it there. */
export async function saveCopyFor(
  draft: Draft,
  version: number,
  outer: { id: string; version: number },
  copyId: string
): Promise<void> {
  const shown = await run<WorkflowShow>(['workflow', 'show', `${outer.id}@${outer.version}`])
  const scope: Scope = shown.layer === 'user' ? 'user' : 'project'
  const source = fromWorkflow(shown.workflow)
  const from = `${WORKFLOW_PREFIX}${draft.id}@${version}`
  const uses = `${WORKFLOW_PREFIX}${copyId}@1`
  const moved = {
    ...source,
    nodes: source.nodes.map((n) => (n.uses === from ? { ...n, uses } : n))
  }
  await saveWorkflow({ ...draft, id: copyId }, { known: false, version: undefined, scope })
  try {
    await saveWorkflow(moved, { known: true, version: outer.version, scope })
  } catch (error) {
    // Nothing uses the copy yet; the first error is the one to report.
    await deleteWorkflow(copyId, scope).catch(() => undefined)
    throw error
  }
}

/** The delete command, for one version or for all of them; still without `--yes` or `--preview`. */
export function deleteArgs(id: string, scope: Scope, version: number | null): string[] {
  const ref = version === null ? id : `${id}@${version}`
  return ['workflow', 'delete', ref, ...(scope === 'user' ? ['--user'] : [])]
}

export function deleteWorkflow(
  id: string,
  scope: Scope,
  { version = null, force = false }: { version?: number | null; force?: boolean } = {}
): Promise<unknown> {
  return run([...deleteArgs(id, scope, version), ...(force ? ['--force'] : []), '--yes'])
}
