# Example: plan, code and review until the review passes

`plan-code-review` splits a change between three roles. A planner writes the plan, a coder
follows it, and a reviewer checks the result. When the review finds something that must be
fixed, the work goes back to the coder. A person signs off at the end.

```mermaid
flowchart TD
  plan[Plan] --> code[Code]
  code --> review[Review]
  review --> verdict{Verdict}
  verdict -->|changes| code
  verdict -->|passed| signoff((Sign off))
```

| Node | Step definition | Takes | Hands on |
|---|---|---|---|
| `plan` | [`plan-change@1`](steps/plan-change.yaml) | the request | `change_plan` |
| `code` | [`write-code@1`](steps/write-code.yaml) | `change_plan` | `implementation` |
| `review` | [`review-code@1`](steps/review-code.yaml) | `change_plan`, `implementation` | `review_report` |
| `verdict` | [`review-verdict@1`](steps/review-verdict.yaml), decided by an agent | | branch `changes` or `passed` |
| `signoff` | [`sign-off@1`](steps/sign-off.yaml), an approval | | |

- **The review cannot be skipped.** `signoff` opens only after `verdict` chooses `passed`.
- **The loop has a limit.** After three rounds of `changes` the loop is refused (`max_loops: 3`).
- **The reviewer changes no files.** `review-code` has the `review` profile.

## Install and run

```sh
examples/plan-code-review/install.sh       # add --project for this project only
orca-planner plan create points request.md --workflow plan-code-review --hitl --yes
orca-planner instructions points
```

No step names a model, so every step uses the plan's default. To review with another model than
the one that wrote the code, give the node a worker:

```yaml
review: {uses: review-code@1, worker: {model: claude-opus-5-6}}
```

## Use it inside another workflow

The workflow publishes `implementation`, so another one can run it as a single node. This one
takes a Jira ticket through it, with the two steps of [`jira-workflow`](../jira-workflow/):

```yaml
id: jira-ticket
description: Take a Jira ticket through plan-code-review and update it.
diagram: |
  flowchart TD
    intake[Read ticket] --> change[[Plan, code and review]]
    change --> close[Update ticket]
nodes:
  intake: {uses: jira-intake@1}
  change: {uses: workflow:plan-code-review@1}
  close: {uses: jira-close@1}
```
