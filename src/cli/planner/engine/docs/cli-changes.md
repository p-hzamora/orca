# CLI changes: `plan_id`, `plan list`, `plan delete`, `task edit`

New commands, flags, JSON keys, outcomes and error codes added after the rename. One row per name.
Read ["Old name, new name"](../README.md#old-name-new-name) first for the plan, task and step vocabulary. Every command
accepts `--json`; the envelope is `{"ok": true, "result": ...}` or `{"ok": false, "error": ...}`.

## Commands

| Name | Kind | What it does |
| --- | --- | --- |
| `plan list` | command | Lists every plan: `plan_id`, `open`, `hitl`, `task_count`, `finished_count`, ordered by plan ID. An empty store is an empty list, exit 0. |
| `plan delete PLAN_ID` | command | Without `--yes`, a dry run that counts what it would remove and exits 2 with `confirmation_required`. With `--yes`, removes the plan, its tasks with their event logs and evidence, its links, the pins and run records that name them, and the workspace receipt. |
| `plan edit PLAN_ID` | command | Changes an open plan's `--name`, `--description` and `--hitl`/`--no-hitl` in place; omitted options keep their value and the plan ID never changes. A new `hitl` is applied to every task. Same edit again: `unchanged`. |
| `plan unbind PLAN_ID` | command | Forgets the workspace that coordinates the plan (`plan_id`, `workspace`, `outcome`: `unbound` or `unchanged`). The plan and the workspace stay. Needs `--yes`. |
| `plan stop PLAN_ID`, `plan resume PLAN_ID` | command | While a plan is stopped, no claim, dispatch or `orca start` works in it (`plan_stopped`). Agents that run are not touched. Need `--yes`. |
| `step release TASK_ID STEP_ID ASSIGNMENT` | command | Cancels a claim: the step is pending again and the attempt is `cancelled`, not failed. `--force` for one given to an Orca worker, after stopping it. Needs `--yes`. |
| `plan refresh PLAN_ID` | command | Brings the saved edits of its workflows and steps into the plan. `tasks` lists each one's `outcome` (`updated`, `unchanged`, `skipped`), the steps `changed` and `kept`, and a `reason`. `--preview` saves nothing; otherwise needs `--yes`. |
| `step agent TASK_ID STEP_ID` | command | Chooses the model of one step in this task (`--model`, `--effort`) until it is claimed. |
| `step-definition share STEP_ID` | command | Marks a step definition as shared; `--off` takes the mark off. |
| `task edit TASK_ID` | command | Changes `--request`, `--workflow`, `--param` and the links into the task (`--takes`, `--no-takes`) in place, keeping its ID and plan. Allowed only while nothing has started. Needs `--yes`. |
| `store import --from PATH` | command | Copies the plans, tasks, events and evidence of another store into this one, rewriting absolute evidence paths. Preview without `--yes` (exit 2); `store_clash` on an ID with other content, `--skip-clashes` to import the rest. The source is never changed. |

## Flags

| Name | Kind | What it does |
| --- | --- | --- |
| `--force` | flag of `plan delete` | Allows deleting unfinished work (`plan_unfinished`), finished work (`plan_finished`) and a bound plan (`plan_bound`, the receipt is removed). Never overrides `plan_step_active`. |
| `--replace` | flag of `plan bind` | Moves the plan to this workspace and unbinds the plan the workspace coordinated, instead of `plan_bound` or `workspace_bound`. |
| `--move-task TASK_ID` | flag of `plan bind --replace` | Points the task at `--project` together with the bind. Repeatable. |
| `--preview` | flag of `workflow delete` | Lists what uses the workflow, and what uses that in turn; deletes nothing. |
| `--ticket NAME=VALUE` | flag of `task create`, `task edit` | The tracker ticket the task comes from: `provider` (`jira`, `linear`, `github`, `gitlab`), `key` and `url`, with an optional `title` and `account`. Repeat for each field; an edit replaces the whole ticket. The planner stores it and never calls the tracker: the ticket's text belongs in the request. |
| `--no-ticket` | flag of `task edit` | Drops the ticket; the request stays. |
| `--no-project` | flag of `task create` | Records no project instead of the current folder. |
| `--new-version` | flag of `step-definition edit`, `workflow edit` | Saves the change as the next version. Without it the edit is now in place, also when something uses the version; before, that made a new version. Both take `ID@V`. |
| `--yes` | flag of `plan delete`, `task edit` | Confirms the write. Without it `plan delete` is a dry run. |
| `--project PATH` | flag of `task edit` | Moves an unstarted task to another project (an absolute folder). |
| `--from PATH`, `--backend`, `--skip-clashes` | flags of `store import` | The source store, its backend, and import-the-rest on clashes. |
| `--request FILE` | flag of `task edit` | A file with the new request. |
| `--workflow W[@V]` | flag of `task edit` | Rebuilds the task from this workflow; `--param` values are then taken from the command only. A new workflow must still produce every output its links name. |
| `--takes FROM_TASK:OUTPUT` | flag of `task edit` | Replaces all links into the task; repeatable; may name a task added later than this one. |
| `--no-takes` | flag of `task edit` | Removes every link into the task; with `--takes` it is `invalid_usage`. |
| `--param NAME=VALUE` | flag of `task edit` | A workflow parameter. Without `--workflow` it overrides the current value. Repeatable. |

## JSON keys

| Name | Kind | Where and what |
| --- | --- | --- |
| `plan_id` | JSON key | The plan that owns the task. In `task show --json`, in every entry of `task list --json`, in `plan list --json`, in the `plan delete` result and in the `task edit` result. Text output prints `Plan:` in `task show` and `plan:` per line in `task list`. |
| `project` | JSON key | `task show`, `task list` and `task edit`: the task's project folder; absent for a task without one. |
| `ticket` | JSON key | `task show` and `task list`: the ticket's `provider`, `key`, `url`, `title` and `account`; absent for a task without one. |
| `owner` | JSON key | `step-definition show` and `list`: the only workflow that uses the step definition; `null` when it is shared. |
| `worker` | JSON key | `task show`, on each step: the model chosen for this task; `spec.worker` stays the workflow's. |
| `open` | JSON key | `plan list`: `true` until the plan is compiled (sealed). Text output prints `open` or `sealed`, and `hitl` or `no-hitl`. |
| `hitl` | JSON key | `plan list`: whether the plan's tasks wait for a person at gates. |
| `name`, `description` | JSON key | `plan create`, `plan show`, `plan list` and `plan edit`: the plan's optional name and description; empty for plans stored before they existed. |
| `task_count` | JSON key | `plan list`: tasks in the plan. |
| `finished_count` | JSON key | `plan list`: finished tasks in the plan. |
| `stopped` | JSON key | `plan show`, `plan list` and `instructions`: whether the plan is stopped. |
| `cancelled` | JSON key | `task show`, on each attempt: the claim was given back with `step release`. |
| `waited_by` | JSON key | `task delete`: the tasks that only waited for the deleted one. Also `receipt`: it had a workspace of its own, which stays open. |
| `evidence_files` | JSON key | `plan delete`: archived evidence files removed (or, in a dry run, that would be). Also `tasks`, `links`, `pins`, `runs` and `receipt`. |
| `outcome` | JSON key | `plan delete`: `deleted`. `task edit`: `edited` or `unchanged`. `plan edit`: `saved` or `unchanged`. |

## Outcomes

| Name | Kind | Meaning |
| --- | --- | --- |
| `unchanged` | result value | A `task edit` or `plan edit` with the same values again: nothing is written, exit 0. |

## Error codes

Refusals of `plan delete` fire in this order: `unknown_plan`, `plan_step_active`, then
`plan_unfinished` or `plan_finished`, then `plan_bound`.

| Name | Kind | Raised when |
| --- | --- | --- |
| `unknown_plan` | error code | A `plan delete` or `task edit` names a plan that does not exist (or a task that has no plan). |
| `plan_step_active` | error code | A step of the plan is claimed or dispatched and not settled. Also raised by `plan unbind`, and by `plan bind --replace` for either plan. Refused even with `--force`: settle it with `step complete` or `step fail`, or give it back with `step release`. Also raised by `task delete`. |
| `plan_unfinished` | error code | The plan has unfinished tasks. Repeat with `--force`. |
| `plan_finished` | error code | Every task is finished: the plan is history. Repeat with `--force`. |
| `plan_bound` | error code | The plan is bound to a coordinator workspace (`plan bind` raises it too for another workspace). Repeat with `--force` on `plan delete`; the receipt is removed. |
| `workflow_gate` | error code | A `plan edit --no-hitl` while an open decision has no `resolve` rule and no agent; `error.metadata.decisions` lists them. |
| `confirmation_required` | error code | A `plan delete` without `--yes`, exit 2; `error.metadata` holds the counts. |
| `task_outputs_used` | error code | A `task delete` of a task whose outputs others take; `error.metadata.used_by` names them. It replaces the old refusal of every task in a plan. |
| `plan_stopped` | error code | A claim, a dispatch or an `orca start` in a stopped plan. |
| `worker_not_stopped` | error code | A `step release` without `--force` of an assignment given to an Orca worker; `error.metadata.dispatch_id` names it. |
| `task_started` | error code | A `task edit`, a `plan edit` that changes `hitl`, or a `plan bind --move-task` to another project, after a claim, evidence or a resolved decision; the message gives the reason. |
| `invalid_ticket` | error code | A `--ticket` with an unknown or missing field, a line break, or a URL that is not http or https. |
| `plan_sealed` | error code | A `plan edit`, or a `task edit` or `task delete` of a task whose plan was compiled from a plan file: edit the file and compile a new plan. |
| `invalid_plan` | error code | A `task edit` with a workflow that does not produce every output a link names, or `--param` with no workflow. Nothing changes; `error.metadata.errors` lists each problem. |
| `breaks_workflows` | error code | A `step-definition edit` or `workflow edit` in place would break workflows that use the item; `error.metadata.workflows` lists the problems of each. |
