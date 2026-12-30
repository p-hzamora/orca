# Store, settings and errors

## Global options (before the command)

| Option                   | Meaning                                                          |
| ------------------------ | ---------------------------------------------------------------- |
| `--store PATH`           | A directory (file backend) or a database file (sqlite).          |
| `--backend file\|sqlite` | Default `file`.                                                  |
| `--env-file PATH`        | `KEY=VALUE` settings for this run (env `ORCA_PLANNER_ENV_FILE`). |
| `--json`                 | One JSON envelope; also accepted after the command.              |

Settings, first match wins, and backend and path resolve on their own: option, environment
(`ORCA_PLANNER_BACKEND`, `ORCA_PLANNER_STORE`), settings file, `.orca-planner/config.toml`
(`[storage] backend`, `path`; the path counts only when its backend is the chosen one), the Orca
store, then the standalone default (`.orca-planner` or `.orca-planner/plans.sqlite3`).

The Orca store applies only when Orca started the engine (`ORCA_PLANNER_CENTRAL=1`, which Orca
sets, with `ORCA_PLANNER_HOME` non-empty). Then plans, tasks and evidence live in
`ORCA_PLANNER_HOME` (the Orca data folder, such as `~/.config/orca/planner`; `plans.sqlite3` there
for sqlite) whatever the current directory, so `plan list` gives the same answer from any folder.
Outside Orca nothing changes: the store is `.orca-planner` of the current project. Choose another
store with `--store`, `ORCA_PLANNER_STORE` or `[storage] path`; each still beats the Orca store.
User workflow store: `ORCA_PLANNER_WORKFLOW_HOME`, else `ORCA_PLANNER_HOME`, default `~/.orca-planner`.

## Projects in one store

Each task records its project: the absolute folder of the invoking command (`--project` or the
current directory), stored as `project` in `task.json` and shown by `task show`, `task list` and
`task edit`. One plan may hold tasks of several projects. `orca dispatch` starts a task's worker in
that task's project and reads that project's `[orca]` defaults; a missing folder is
`project_unavailable`. Move an unstarted task with `task edit TASK_ID --project PATH --yes`. A task
without a project (made before this field existed) runs in the folder of the invoking command.
Project workflow and step layers (`steps/`, `workflows/`, pins, runs) stay in each project.

Paths compare lexically (no symlinks resolved): Windows paths ignore case and `/` or `\`, macOS
paths ignore case and Unicode form, Linux paths are exact.

## Import an existing store

```bash
orca-planner store import --from PATH [--backend file|sqlite] [--skip-clashes] [--yes]
```

`PATH` is a project folder, its `.orca-planner`, or a plan store folder or database; the backend is
detected unless given. Without `--yes` the command previews and exits 2 (`confirmation_required`);
nothing is written. The source is only read, never changed or deleted. For each plan and task:

- Absent here: copied with its events (original times kept) and evidence. Evidence paths are
  absolute, so they are rewritten to the copy inside this store. A task without a project takes the
  source project.
- Already here with the same content, evidence and owner plan: left alone (`unchanged`); repeating
  an import changes nothing.
- Same ID with other content, another project or another plan: a clash. Import stops, writes
  nothing and fails with `store_clash`, listing each clash (`metadata.clashes`). A clashing task
  makes its plan clash and the reverse, so a task never lands without its plan. `--skip-clashes`
  imports the rest. To keep both, rename the plan or task in the source first.

```toml
[storage]
backend = "file"
path = ".orca-planner"
[capabilities]
probe = "my-probe --json" # prints {"skills": [...], "agents": [...]}
[orca]
repo = "id:REPO_ID" # dispatch defaults: repo, base, model, effort (reference orca)
model = "claude-sonnet-5-5"
```

## Where things live

```text
.orca-planner/
  config.toml
  steps/ID@V.yaml, workflows/ID@V.yaml   project workflow store
  tasks/ID/task.json, events.jsonl       tasks (file backend)
  tasks/ID/evidence/STEP/ASSIGNMENT/     archived outputs (both backends); see below
  plans/ID/plan.json                     plans (file backend)
  plans.sqlite3                          sqlite backend (plans and tasks)
  pins/WF@V/TASK                         which tasks pin a workflow version
  runs/WF@V/TASK.json                    finished runs, for promotion
  memory/                                file memory
ORCA_PLANNER_HOME/                       Orca store: tasks/, plans/ or plans.sqlite3 (run through Orca)
~/.orca-planner/                         user workflow store, shared by every project
  steps/, workflows/                     written with --user
  pins/, runs/                           pins and runs of user workflows, from every project
  projects/<tag>                         projects that saved a workflow; their workflows protect user step definitions
```

`task.json` (file backend) leaves out every field that holds its default (empty list, `null`,
empty object); reading fills them back, so older full files still load. The sqlite backend stores
the full document. A changed model default is therefore a migration.

Evidence layout: a single file output lands at `ASSIGNMENT/<file name>`; a directory, or a second
file with the same name in that assignment, lands at `ASSIGNMENT/<output>/<name>`. Re-archiving the
same bytes is `unchanged`. Tasks archived earlier keep their stored paths and still resolve.

`task delete` removes, in this order: the event log, the evidence folder, then `task.json`
(file backend), or the `events` and `tasks` rows (sqlite); plus the task's pins and runs in the
project and user stores.

Only `steps/` and `workflows/` of a project belong in git; the rest is runtime state. Keep
reusable workflows (a DDD build, a k8s deploy, a test run for one language) in the user workflow store
with `--user`, and share them with `workflow export` / `workflow import`. An edit of a user
item changes it for every project that uses it, unless it is saved with `--new-version`.

## Error codes

| Code                                                                                       | Cause and fix                                                                                                                          |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `confirmation_required`                                                                    | Add `--yes` (exit 2).                                                                                                                  |
| `invalid_usage`, `invalid_settings`                                                        | Read the command's `--help` (exit 2).                                                                                                  |
| `workflow_gate`                                                                            | The task's rules refused it: not ready, missing evidence key, open decision, write conflict, cross-task wait (`metadata.waiting_for`). |
| `task_exists`, `plan_exists`                                                               | Same ID, different inputs; `task_exists` also when a task of a compiled plan already belongs to another plan.                          |
| `unknown_task`, `unknown_plan`, `unknown_step`, `unknown_workflow`, `unknown_guide`        | Check the ID; for tasks and plans `--store` and `--backend`, for step definitions and workflows the store layer (project or `--user`). |
| `invalid_parameter`                                                                        | A `--param` the workflow does not declare.                                                                                             |
| `invalid_plan`, `invalid_plan_file`, `invalid_workflow`, `invalid_step`, `invalid_diagram` | `metadata.errors` lists each problem.                                                                                                  |
| `plan_sealed`, `plan_bound`                                                                | `task create` on a compiled plan; `plan bind` on a plan already bound to another workspace.                                            |
| `renamed_name`                                                                             | An old command name; `metadata.old` and `metadata.new` name the replacement (exit 2).                                                  |
| `in_use`                                                                                   | A delete hit a version still used (`metadata.pinned_by`). `task delete` frees pins.                                                    |
| `breaks_workflows`                                                                         | An edit in place would break workflows that use the item (`metadata.workflows`). Keep what they need, or use `--new-version`.          |
| `task_unfinished`, `task_outputs_used`                                                     | `task delete` refused: add `--force` for unfinished work; delete the tasks in `metadata.used_by` first.                                |
| `plan_stopped`                                                                             | A person stopped the plan. Start nothing; they continue it with `plan resume PLAN_ID --yes`.                                           |
| `worker_not_stopped`                                                                       | `step release` of a dispatched step: stop its worker in Orca, then repeat with `--force`.                                              |
| `promotion_refused`                                                                        | No finished run passed verify.                                                                                                         |
| `bundle_conflict`                                                                          | A version exists with different content; nothing imported.                                                                             |
| `orca_unavailable`                                                                         | Orca failed or timed out; `orca reconcile` before retrying.                                                                            |
| `store_clash`                                                                              | `store import` found an ID with other content; rename it or use `--skip-clashes`.                                                      |
| `invalid_project`, `project_unavailable`                                                   | `--project` is not an absolute folder; a task's project folder is gone.                                                                |
| `store_error`, `invalid_record`                                                            | The store is unreadable or not where expected.                                                                                         |
| `npx_missing`, `npx_failed`                                                                | `skills install`, `status` and `uninstall` run `npx skills`; install Node.js, or read the `output` metadata.                           |
| `CMN-500`                                                                                  | Unexpected; see `${XDG_STATE_HOME:-~/.local/state}/orca-planner/errors.log`.                                                           |
