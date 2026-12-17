# Authoring gaps found while building react-feature (2026-12-15)

Status: notes, not agreed. Found while authoring `react-coding-step@1`, `react-feature@1` and
the `gui-to-orca` program (user store, Orca project). See also `../session-groups/proposal.md`.

## 1. `params.X` on a step node is validated but not resolved

```yaml
nodes:
  verify: {uses: react-verify@1, with: {runner: params.runner}}
```

`workflow validate` accepts it. `plan create` stores the literal string `"params.runner"` as
the task's parameter. Only sub-workflow nodes (`uses: workflow:...`) forward `params.X`.

Expected: either resolve `params.X` on step nodes like on sub-workflow nodes (preferred: one
rule for both), or refuse it at `workflow validate` with `invalid_workflow`.

Workaround used: step parameters default to a description ("the repository's test command, from
its agent rules, else package.json") and literal `with:` values on step nodes.

## 2. A loop-back decision makes every later output "may not run" for programs

`program compile` refuses an edge whose output comes from a task after an open decision:

```
output 'delivery' comes from task 'merge', which may not run (skipped branch or open decision)
```

It does so even when the decision's other branch only loops back to an earlier node
(`gate -->|fix| impl`, `gate -->|pass| verify`). A loop branch cannot skip the nodes after the
gate: after the loop, the gate is decided again, and after `max_loops` only the forward branch
remains. So `merge` always runs or the plan fails.

Expected: when computing "may not run", ignore decision branches that point back to an
ancestor (loops); only forward branches that lead to disjoint paths can skip a task.

Workaround used: the gate is an approval (`approved -> verify`, `rejected -> impl`), which the
compile check accepts; with `--no-hitl` the coordinator approves or rejects from the audit.

## 3. Pins from a deleted test store are still honoured

A scratch store created with `--store /tmp/.../.orca-planner` registers in
`~/.orca-planner/projects/`. Its workflows kept pinning user-store steps, so `step edit` wrote
new versions instead of editing in place and `step delete` was refused with `in_use`, while
`step show` listed no pins until the delete error named them. After deleting the directory the
pins disappeared.

Expected: `step show` lists pins from every registered project (it showed `pinned_by: []`), or
temporary stores do not register as projects.

## 4. No `program delete`, and plans in a program cannot be deleted

`plan delete` refuses a plan in a program (`plan_in_program`) and there is no `program delete`.
Removing a finished program needs hand deletion of `plans/<id>` and `programs/<id>`, which leaves
the plans' pins on workflows behind (`workflow show` still lists them, `workflow delete` says
`in_use`) until `workflow delete --force`. Expected: `program delete PROGRAM [--force]` that
deletes its plans, pins and run records like `plan delete` does.
