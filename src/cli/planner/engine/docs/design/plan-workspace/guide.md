# Plan and task workspaces

This guide covers how workspaces and workers are placed, and how work moves between tasks.
[spec.md](spec.md) and [verification.md](verification.md) record the earlier one-workspace-per-plan
design with nested worktrees and are kept as history.

## What happens

| Workspace | Opened by | Its coordinator |
| --- | --- | --- |
| `plan-<id>` | `orca start PLAN_ID` | starts task workspaces in dependency order; dispatches no step |
| `task-<id>` | `orca start --task TASK_ID` | merges its producers' work, runs the task's steps as workers in the same worktree |

- **Workers** default to `--placement current`: no extra checkout, and a step sees the files
  earlier steps made. `child` and `top-level` are opt-ins.
- **Writers lock files.** Ready steps run together, also when their `writes` overlap. Each
  worker locks the files it changes (`step lock`) and takes `@commit` to stage and commit. The
  engine keeps the locks; that workers ask for them is a prompt rule.
- **`current` is checked.** `dispatch` refuses it (`placement_outside_project`) unless the
  caller's folder is a checkout of the task's repository (same git common directory; for a
  folder outside git, inside the project folder).
- **Order** comes from the plan's links. `orca start --task` is refused while any linked
  producer is unfinished, whatever the link mode.

## Tasks that change the same files

By default unlinked tasks whose `writes` overlap take turns in plan order. With the plan's
`parallel_tasks` setting (`plan create|edit --parallel-tasks`, or the key in a plan file) they run
at the same time, because each has its own worktree. Links always hold.

- Plan order alone carries nothing over: an unlinked task starts from the configured base, so it
  can conflict at the merge even after waiting. Use a link when a task needs another's work.
- Every claim records its checkout. Two tasks run from the same one still take turns
  (`workflow_gate`), because file locks stop at the task.

## Merging between tasks

The task coordinator does the merge, in its own worktree, before it dispatches anything:

1. A producer's coordinator commits its work on its workspace branch. Its receipt records the
   branch.
2. `orca start --task` bases the dependent workspace on the first producer's branch.
3. The prompt lists `git merge BRANCH` for every producer and has the coordinator resolve
   conflicts and commit.
4. When the plan is done, the plan coordinator merges the branches of the tasks nothing depends
   on into its own branch, one at a time in plan order.

On a conflict the coordinator reads both tasks' requests and evidence and keeps what both asked
for; it escalates only when they contradict each other. After the last merge it runs the checks
again, since merges without a conflict can still break each other. This is a prompt rule.

Nothing is merged into main. A producer with no recorded branch in this repository (another
repository, or completed without a task workspace) is named in the prompt with no merge.

A task coordinator reports to the terminal that ran `orca start --task` with
`orchestration send --type handoff`; the plan coordinator waits with `orchestration check --wait`
and rereads `instructions` on each report or timeout.

## How to use it

Configure `[orca]` in `.orca-planner/config.toml`:

```toml
[orca]
repo = "id:REPO_ID"           # needed by orca start and by top-level workers
model = "claude-sonnet-5-5"   # worker model, and the coordinator's unless overridden
placement = "current"         # current (default) | child | top-level
coordinator_model = "claude-opus-5-5"  # orca start only; defaults to model
# coordinator_effort = "high"
```

Hand a task, or a whole plan, to a coordinator, then stop:

```sh
orca-planner orca start svc --yes
orca-planner orca start --task api --yes
orca-planner orca start svc --yes --json            # the receipt as JSON
```

The receipt is saved as `<store>/workspaces/plan-<id>.json` (`task-<id>.json`). With the
sqlite backend the `workspaces/` folder sits next to the database file. A task receipt also
carries `task_id` and `branch`. `plan delete` removes the receipts of the plan and its tasks,
not the Orca worktrees.

From the coordinator's worktree, or any other directory, the same task is reachable:

```sh
orca-planner --store /abs/project/.orca-planner --project /abs/project task show csv-import
ORCA_PLANNER_STORE=/abs/project/.orca-planner ORCA_PLANNER_PROJECT=/abs/project \
  orca-planner orca dispatch csv-import intake intake-1 --run RUN_ID --yes
```

Choose a placement for one dispatch:

```sh
orca-planner orca dispatch csv-import intake intake-1 --run RUN_ID --yes                          # current
orca-planner orca dispatch csv-import intake intake-1 --run RUN_ID --placement child --yes
orca-planner orca dispatch csv-import intake intake-1 --run RUN_ID --placement top-level --base main --yes
```

### Errors

| Situation | Code | Exit |
| --- | --- | --- |
| `current` outside a checkout of the task's repository | `invalid_usage` (`placement_outside_project`) | 2 |
| `orca start --task` while a producer is unfinished, or for a task with no plan | `workflow_gate` | 1 |
| `placement` (config or flag) is not `child`, `current` or `top-level` | `invalid_settings` (`invalid_placement`) | 2 |
| `top-level` dispatch, or `orca start`, without a repo | `invalid_usage` (`missing_orca_repo`) | 2 |
| `orca start` without a model | `invalid_usage` (`missing_worker_model`) | 2 |
| `model` or `coordinator_model` without a known prefix, or a legacy `agent` or `coordinator_agent` key | `invalid_settings` | 2 |
| Both or neither of `PLAN_ID` and `--task` | `invalid_usage` | 2 |
| Unknown task or plan | `unknown_task`, `unknown_plan` | 1 |
| A repeated dispatch with a different placement | `workflow_gate` | 1 |
| Orca down, missing or answering badly | `orca_unavailable` | 1 |

When `orca start` fails with `orca_unavailable`, nothing is saved: no receipt and no
temporary file. Run the same `orca start` again once Orca is back. If an earlier attempt did
create the worktree but its reply was lost, the retry finds the worktree by name
and adopts it, so no second coordinator starts. The error's `next` hint names
`orca reconcile`, but that command is for dispatches; for `orca start` the retry is the
recovery.

Retry an assignment with the placement it was reserved with: `--placement child` for one
reserved while `child` was the default, `--placement top-level` for one saved before placement
existed (it reads back as `top-level`).

## Where the code lives

All paths are under `src/orca_planner/`.

| Piece | Path |
| --- | --- |
| `WorkerPlacement` value object | `bounded_context/planning/domain/entities/worker_placement.py` |
| `Dispatch.placement`, optional `repo` | `bounded_context/planning/domain/entities/step.py` |
| Prompt renderer and templates `coordinator_prompt@5` | `bounded_context/planning/domain/services/coordinator_prompt.py` |
| `[orca]` defaults with placement and coordinator keys | `bounded_context/planning/application/dtos/orca_defaults_dto.py` |
| Receipt DTO | `bounded_context/planning/application/dtos/workspace_receipt_dto.py` |
| Ports | `bounded_context/planning/application/ports/i_orca_workers.py`, `i_workspace_receipts.py` |
| `orca start` handler | `bounded_context/planning/application/handlers/commands/orca_start_handler.py` |
| Placement in dispatch and instructions | `orca_dispatch_handler.py`, `workflow_handler.py`, `handlers/queries/instructions_handler.py` |
| Placement → Orca selector, `worktree show/create` | `bounded_context/planning/infrastructure/outbound/orca/workers_adapter.py` |
| Atomic, locked receipt files | `bounded_context/planning/infrastructure/outbound/persistence/workspace_receipts_adapter.py` |
| CLI command, `--placement`, `--project`, settings | `interfaces/cli/commands/orca_commands.py`, `interfaces/cli/app.py`, `interfaces/cli/bootstrap.py` |
| Text output of a receipt | `interfaces/cli/responses/workspace_response.py` |

Only `workers_adapter.py` knows Orca's argv. The placement maps there: `child` →
`new-child`, `current` → `current`, `top-level` → `new-top-level`. A happy `orca start` makes
two Orca calls, a read-only `worktree show --worktree name:<workspace>` and one
`worktree create ... --no-parent`, both pinned to `--environment local --json`. The handler
saves the receipt only after Orca answers, under a per-subject lock.

Changing the prompt wording means a new template version: bump `TEMPLATE_VERSION` in
`coordinator_prompt.py` and add new snapshot files. Never edit a released version's snapshots.

## How it is verified

Automated tests drive the CLI against a fake Orca. The fake is the `FAKE_ORCA` script in
`tests/test_orca.py`, selected with `ORCA_CLI_COMMAND`. It records every call in the JSON
file named by `FAKE_ORCA_STATE`, and its failure switches are `FAKE_ORCA_FAIL`,
`FAKE_ORCA_LOSE_RECEIPT` and `FAKE_ORCA_SHOW_ERROR`.

```sh
uv run pytest -q tests/test_orca*.py tests/test_central_dispatch.py \
  tests/test_coordinator_prompt_v2.py tests/test_worker_placement.py
uv run pytest -q          # the whole suite, including the dispatch and reconcile guards
uv run ruff check .
```

| Test file | Covers |
| --- | --- |
| `tests/test_orca.py` | Default `current`, placement mapping, flag beats config, `top-level` without repo, invalid placement, old dispatch/reconcile guards |
| `tests/test_worker_placement.py` | The `WorkerPlacement` value object |
| `tests/test_orca_defaults.py` | `[orca]` key validation, coordinator resolution, `instructions` with and without `--repo` |
| `tests/test_orca_start.py` | One launch and a receipt, idempotent re-run, adoption after a lost reply, `orca_unavailable` saves nothing, coordinator settings, the store seen from another directory |
| `tests/test_orca_start_plan.py` | `plan-<id>` workspace; `task-<id>` order, base and merge |
| `tests/test_central_dispatch.py` | Project defaults; `current` refused outside the task's project |
| `tests/test_coordinator_prompt_v2.py` | Loop order, store on every command, determinism, snapshots `tests/snapshots/coordinator_prompt@5.*.txt` |
| `tests/test_orca_start_docs.py` | The skill guide, README and cheatsheet name the command and the settings |

To try it by hand without a real Orca, copy the fake out of the tests and point orca-planner
at it. Work in an empty directory with the `feature-tdd` example installed (see the README).

```sh
python3 - <<'EOF'
import pathlib
src = pathlib.Path("/path/to/orca-planner/tests/test_orca.py").read_text()
body = src.split('FAKE_ORCA = """\\\n', 1)[1].split('\n"""\n', 1)[0]
p = pathlib.Path("fake-orca"); p.write_text("#!/usr/bin/env python3\n" + body + "\n"); p.chmod(0o755)
EOF
export ORCA_CLI_COMMAND=$PWD/fake-orca FAKE_ORCA_STATE=$PWD/orca.json
echo 'Add CSV import in src/importer.py. An empty file imports zero rows.' > request.md
mkdir -p .orca-planner
printf '[orca]\nrepo = "id:REPO_ID"\nmodel = "claude-sonnet-5-5"\n' > .orca-planner/config.toml
orca-planner plan create csv-import request.md --workflow feature-tdd --no-hitl --yes
orca-planner orca start csv-import --yes                  # worktree wt_1, terminal term_1
orca-planner orca start csv-import --yes                  # same receipt, no new Orca call
FAKE_ORCA_FAIL=1 orca-planner orca start csv-import --yes  # still the saved receipt: no Orca call
python3 -c "import json; print(json.load(open('orca.json'))['calls'])"
# ['worktree show', 'worktree create']
```

The fake records the prompt it received under `worktrees[0].prompt` in `orca.json`.
