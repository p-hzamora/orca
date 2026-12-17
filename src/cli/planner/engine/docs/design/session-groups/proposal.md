# Proposal: session groups (several tasks in one worker session)

Status: parked 2026-12-15 (other priorities first). Each task keeps its own worker for now.

Settled while grilling (2026-12-15):

- Grouping is a hint, never a guarantee: if a grouped worker dies or times out, the remaining
  tasks fall back to fresh workers, one per task, and the plan still finishes correctly.
- Orca already supports the mechanism for any agent: `orca orchestration worker-keep-open` and
  `orca orchestration dispatch --task T --to <terminal> --inject`.

Written 2026-12-15.

## Problem

`orca dispatch` runs one task in one worker, and every worker starts from an empty context. A
workflow whose steps share skills and context pays for them once per task:

- Every task reloads the same skills. In `react-coding-step@1` (user store), the frontend steps
  each load some of `modern-web-guidance` (~9 KB), `react-practices`, `typescript-syntax` and
  others.
- Every worker re-explores the repository and re-reads the same inputs, and re-runs lookups an
  earlier task already made (the guidance searches).
- Within one session a loaded skill stays in context and is not loaded again, so the waste
  comes only from crossing sessions.

Today the only fix is to merge steps by hand into one bigger step. That works for adjacent
tasks (`react-design@1` merges guidance research and the contract), but not always:

- A decision node needs at least two branches, each ending on a node. `audit -> gate{fix|pass}
  -> verify` cannot fold `audit` and `verify` into one step, because the gate's `pass` branch
  needs a node after it. The two stay separate tasks and separate workers.
- Merging loses per-task evidence, done-when checks and retry granularity.

## Idea

Let a workflow mark nodes that should share one worker session, without merging their steps.
Tasks stay separate in the plan (own brief, evidence, checks, retries); only the execution is
shared.

```yaml
nodes:
  integrate: {uses: integrate@1,           session: frontend-check}
  audit:     {uses: web-guidance-audit@1,  session: frontend-check}
  verify:    {uses: react-verify@1,        session: frontend-check}
```

- When a task of a group is dispatched, the worker stays open and receives the next ready task
  of the same group as a follow-up message (its brief), instead of a new worker starting.
- The coordinator still records `task complete` per task; `instructions` shows the follow-up as
  a `send` to the open worker rather than a `dispatch`.
- Inside the session, the worker may use its harness's own tools (Claude subagents, the
  `orchestration` skill, Codex equivalents) to fan out, so grouping does not force serial work
  inside one task.

## Rules to decide

- **Same harness only.** Every node of a group resolves to the same agent (`claude-*`,
  `gpt-*`/`codex-*`) after worker precedence (flag, node, step, `[orca]`). Validation refuses a
  group mixing agents. Should different models of one agent be allowed? Probably not: one
  session has one model.
- **Isolation wins over grouping.** A task with `reads_forbidden` cannot share a group with a
  task that writes or reads what it forbids (e.g. blind `write-tests` and `implement`):
  validation refuses it. Profiles `review`/`research` may group with writers only if their
  "changes no files" constraint still holds per task.
- **Order.** A group runs its tasks one at a time in dependency order. Parallel branches in one
  group are serialized; `workflow validate` should warn when grouping removes parallelism.
- **Decisions and approvals** in between (the gate) are resolved by the coordinator as today;
  the session waits open. Open question: idle timeout for a session waiting on a person.
- **Loops.** When a loop reopens a grouped task (gate `fix` -> `impl`), does it reuse the open
  session or start a new one? Reusing keeps context but carries the failed attempt's reasoning.
- **Failure and retry.** `task fail` on one task: retry in the same session, or close the
  session and retry fresh? Likely a fresh worker by default, with a flag to reuse.
- **Worktree.** A group shares one worktree; the group's write set is the union of its tasks'
  `writes`.
- **Evidence.** Unchanged: per task, per assignment ID. The dispatch receipt names the session
  so `reconcile` can attach to it.

## Smaller alternatives

- **Context hand-off without sessions.** Keep one worker per task, but let a step declare
  `carry: [web_guidance]` and keep skill loads lean: the expensive research runs once and later
  steps read its output (what `react-coding-step@1` does now by hand).
- **Allow a decision branch to end the workflow** (`gate -->|pass| END`). It would let
  `audit+verify` merge into one step before the gate, without sessions.

## Next step

If agreed, write the spec (domain: `WorkflowNode.session`; validation rules above; dispatch and
`instructions` changes in the Orca adapter) and run it through `feature-tdd`.
