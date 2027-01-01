# Orca workers

```text
orca-planner orca start PLAN_ID --yes
orca-planner orca start --task TASK_ID --yes
orca-planner orca dispatch TASK_ID STEP_ID ASSIGNMENT --run RUN_ID [--placement current|child|top-level] [--repo SELECTOR] [--model MODEL] [--effort LEVEL] [--base REF] --yes
orca-planner orca reconcile TASK_ID STEP_ID ASSIGNMENT --yes
```

## "Tackle plan X": open its workspace, then stop

When the user says "tackle plan X", "run plan X" or "tackle the request X" (a request made with
`plan create ID REQUEST_FILE` is a plan `ID` with one task), run
`orca-planner orca start X --yes`, report the receipt, and stop. Do not dispatch steps
yourself: it opens one top-level Orca worktree named `plan-<id>` and launches a coordinator
agent in it that starts one `task-<id>` workspace per task, in dependency order.

- Running `orca start` again returns the same receipt and never launches a second coordinator.
  `launched: false` means it adopted an Orca worktree that already had that name; inspect it.
- `orca start --task TASK_ID` opens `task-<id>`, nested under the plan's workspace when it has
  one, with its own coordinator and receipt. It is
  `workflow_gate` while a task it depends on is unfinished. It starts from the first
  producer's branch, and its coordinator merges the others before dispatching. Nothing is
  merged into main. An unknown plan is `unknown_plan`.
- The receipt is saved under `<store>/workspaces/plan-<id>.json` only after Orca
  succeeds. `orca_unavailable` saves nothing: retry `orca start` once Orca is back.
- The plan coordinator's workspace is always top-level, so it needs `repo` under `[orca]`
  (`missing_orca_repo` otherwise).
- `orca start` passes the plan store and the project root as absolute paths (`--store`,
  `--project`, and `--backend sqlite` when used), so the coordinator reads the same plan from
  its own worktree. The same works by hand: `orca-planner --store /abs/.orca-planner --project
  /abs/project plan show X`, or set `ORCA_PLANNER_STORE` and `ORCA_PLANNER_PROJECT`.

## Bound workspace: "you coordinate plan X"

The Orca app can open the workspace itself and then run
`orca-planner plan bind X --workspace WORKTREE_ID --yes`, so the plan's receipt points at
it. An agent there has no coordinator preamble: its prompt says it coordinates plan X, and
the plan usually starts empty. Do not run `orca start X`: it returns the bound receipt and
opens nothing. For each request the user brings, turn it into a task with
`orca-planner task create TASK_ID REQUEST_FILE --plan X --workflow NAME --yes`, then drive it as
the plan coordinator below does (reference `plans`). Binding a plan that is already bound
elsewhere is `plan_bound`; a workspace coordinates one plan, so binding it to a second
is `workspace_bound`.

## You are the coordinator: follow the loop

`orca start` launches two kinds of coordinator; follow the prompt you were given, never the
"tackle plan" rule above, and put its global options (`--store ... --project ...`) right after
`orca-planner` on every command.

```text
=== ORCA-PLANNER COORDINATOR (coordinator_prompt@5) ===
=== ORCA-PLANNER TASK COORDINATOR (coordinator_prompt@5) ===
```

The **plan coordinator** runs `instructions PLAN_ID`, runs `orca start --task TASK` for every
task named there, waits for reports, and repeats. It dispatches no step. When every task is done
it merges their branches one at a time, resolves conflicts so that both tasks' requests hold, and
runs the checks again.

The **task coordinator** merges the branches its prompt names, then loops: `instructions`,
dispatch its own task's ready steps with `--placement current`, end its turn, record each
`worker_done`. The workers share one worktree and run at the same time, about four at
once; each locks the files it changes (see "Shared worktree"). It commits the work and reports to the plan
coordinator.

Decisions and approvals pass on recorded evidence: resolve them yourself. Escalate to the human
only what the plan cannot answer.

## Dispatch

- Load the `orchestration` skill first: it resolves the Orca executable, creates the run
  (`orchestration run-create --objective "..." --environment local --json`) and handles
  `worker_done`.
- `dispatch` claims the step, saves the dispatch intent, starts one worker with the brief, and
  saves the receipt. Repeating it never starts a second worker.
- `--placement` says where the worker runs: `current` (default, the coordinator's own
  worktree), `child` (a new worktree inside the coordinator's workspace), or `top-level` (a new
  root worktree). Only `top-level` needs a repo: find it with `repo list --json` and pass
  `--repo id:REPO_ID`, or set `repo` under `[orca]`. `--base` applies to `child` and
  `top-level`. Without a repo, `top-level` is `invalid_usage` (`missing_orca_repo`); nothing is
  claimed. An unknown placement is `invalid_settings`. `current` run outside a checkout of the
  task's repository is `invalid_usage` (`placement_outside_project`): pass `child` or
  `top-level`.
- Retry an older assignment with the placement it was reserved with, or it is refused
  (`workflow_gate`): `--placement child` while that was the default, `--placement top-level`
  to retry a dispatch reserved before placement existed.
- When Orca wakes you with the worker's `worker_done`, write the evidence file and run
  `step complete` (or `step fail`). A `child` or `top-level` worker has its own worktree: remove
  it once its evidence is archived. Never remove the worktree a `current` worker ran in: it is yours.
  Workers write outputs in their own worktree or a temporary folder, never in the
  coordinator's plan store, and read inputs without changing them. `worker_done` reports
  each output as an absolute path or `branch@sha`; pass those values to `step complete` unchanged.
- The worker's model and effort come from, first match wins: `--model`/`--effort`, the
  model chosen with `step agent`, the workflow node's `worker`, the step definition's `worker`, the plan's default step worker
  (`plan edit PLAN --worker-model M`), then `[orca]` `model`/`effort`. A coordinator, of the plan
  or of a task, takes the plan's default coordinator (`--coordinator-model M`), then `[orca]`.
  Pass a `--model` of your own only when the user asks: it replaces the step's worker. A flag model
  drops an effort declared for another model. orca-planner derives the Orca agent from the
  model id prefix: `claude-*` is `claude`, `gpt-*` and `codex-*` are `codex`. The worker starts
  with `orca orchestration worker-start --agent A --model M [--effort E]`.
- Errors, all `invalid_usage` with exit 2: no model anywhere is `missing_worker_model`; a model
  with no known prefix (an alias such as `opus`, or a blank `--model ""`) is
  `unknown_worker_model`. A node or step definition `worker.model` is not checked until dispatch.
  `--agent` no longer exists: it is a usage error that says to pass `--model`.
- Replaying an assignment with another model of the same agent is refused (`workflow_gate`):
  it already exists with the model it first used. A record saved before models existed accepts
  any model of its agent.
- `reconcile` attaches a worker whose receipt was lost (coordinator crash, timeout) without
  starting another. Run it before retrying after `orca_unavailable`.

## Shared worktree: file locks

Workers dispatched with `current` get these rules and complete commands in their prompt:

```text
orca-planner step lock TASK STEP ASSIGNMENT PATH... [--wait SECONDS] --yes
orca-planner step unlock TASK STEP ASSIGNMENT [PATH...] --yes
orca-planner step locks TASK
```

- A worker locks every file of an edit in one call, all or none, then reads them again, edits,
  commits and unlocks. `paths_locked` names the step that holds one.
- `--wait` is refused (`lock_wait_refused`) while the worker already holds files, so two workers
  never wait for each other. Only `@commit` may be waited for while holding files.
- `@commit` guards git's one index: a worker takes it to stage and commit its own paths.
- `step complete` and `step fail` release the step's locks. For a worker that died, run
  `step fail`, then commit or restore the files it left half edited before `step retry`.
- A step with `writes` can lock only paths inside them.
- Locks are an agreement between workers, not a file system guard. A test that runs while others
  edit can fail for their half-made change, so verify in a step that comes after every writer. In
  a repository whose commit hook runs `lint-staged`, a failing hook resets the whole worktree
  before it restores it and can lose edits made in between: workers run the checks first.
- A `child` or `top-level` worker has its own files. It cannot run while a step with overlapping
  `writes` runs in another worktree (`workflow_gate`).

## Project defaults

So `instructions` prints complete dispatch commands and `orca start` needs no flags:

```toml
# .orca-planner/config.toml
[orca]
placement = "current" # --placement: current (default) | child | top-level
repo = "id:REPO_ID" # --repo, for top-level workers and the coordinator workspace
base = "main" # --base
model = "claude-sonnet-5-5" # --model, after the node, step definition and plan workers
effort = "medium" # --effort, with that model
coordinator_model = "claude-opus-5-5" # orca start only; defaults to model
coordinator_effort = "high" # orca start only; defaults to effort
```

- Each key is a non-empty string; any other key, a bad `placement`, or a `model` or
  `coordinator_model` without a known prefix is `invalid_settings`. The legacy keys `agent` and
  `coordinator_agent` are `invalid_settings` too: rename `agent` to `model` and replace
  `coordinator_agent` with `coordinator_model`.
- The `coordinator_*` keys apply to `orca start` only and never reach the workers. The
  coordinator runs on `coordinator_model`, else `model`, with `coordinator_effort`, else
  `effort`; the agent is derived from the model. With neither, `orca start` is `invalid_usage`
  (`missing_worker_model`) and calls no Orca.
- The project root is the current directory, or `--project PATH` / `ORCA_PLANNER_PROJECT`.
- A dispatch follows the task's project: the worker starts in that folder and that project's
  `[orca]` defaults apply, so one plan can run tasks of several projects. `orca start` uses the
  invoking project.
- The Orca executable is `ORCA_CLI_COMMAND` if set, else `orca-dev` in an Orca dev checkout,
  `orca-ide` on Linux, `orca` elsewhere. Never run bare `orca` on Linux outside Orca's terminals.
