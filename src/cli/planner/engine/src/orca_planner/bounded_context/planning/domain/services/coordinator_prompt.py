"""Coordinator prompt ``coordinator_prompt@5``: a pure renderer, no I/O, clock or environment.

The prompts start the coordinator agent of a plan workspace (``orca start``) or of one task's
workspace (``orca start --task``). Their text is
domain data: tests compare the rendered output byte for byte against snapshots, so any change
to the wording must ship as a new template version.
"""

import shlex
from dataclasses import dataclass
from typing import Final, Literal

type PromptBackend = Literal["file", "sqlite"]

TEMPLATE_VERSION: Final = "coordinator_prompt@5"

PREAMBLE_MARKER: Final = f"=== ORCA-PLANNER COORDINATOR ({TEMPLATE_VERSION}) ==="

TASK_MARKER: Final = f"=== ORCA-PLANNER TASK COORDINATOR ({TEMPLATE_VERSION}) ==="

# str.format fields only; the text has no other braces. Each element is a piece of one line.
_STORE: Final = "".join(
    (
        "Plan store: {store}\n",
        "Project root: {project}\n",
        "Storage backend: {backend}\n",
        "\n",
        "This workspace has no plan store of its own. Run every orca-planner command with",
        ' these global options right after "orca-planner": {globals}. Never run orca-planner',
        " without them.\n",
        "Orca runs the planner as `orca planner`: wherever this prompt or a command's output\n",
        "says `orca-planner`, run `orca planner` with the same arguments.\n",
        "\n",
    )
)

_DECIDE: Final = "".join(
    (
        "Decisions and approvals: pass them on evidence. Nobody is waiting to be asked. When",
        " a task needs a decision or an approval, check the recorded evidence against its",
        " criteria and resolve it yourself with: orca-planner {globals} decision resolve TASK",
        ' NODE BRANCH --reason "WHY" --yes\n',
        "These rules replace any line of the instructions protocol that says to ask the user.\n",
        "\n",
    )
)

_CONFLICTS: Final = "".join(
    (
        "Merge conflicts are yours to resolve: tasks may have changed the same files at the same",
        " time. Read what both tasks were asked and what they recorded (orca-planner {globals}",
        " task show TASK --json), then write the result that does both. Never take one side",
        " whole, and never skip a branch. Commit the merge. Escalate only when the two requests",
        " contradict each other.\n",
    )
)

_ESCALATE: Final = "".join(
    (
        "Escalate to the human only what you cannot resolve from the plan: say what you tried",
        " and what you need.\n",
        "\n",
    )
)
_TEMPLATE: Final = "".join(
    (
        "=== ORCA-PLANNER COORDINATOR (coordinator_prompt@5) ===\n",
        "You are the coordinator of plan {plan_id}. Run it to the end yourself: no human is",
        " in the loop, and you do not hand the work back to the session that started you.\n",
        "\n",
        _STORE,
        "Each task of this plan runs in its own workspace, task-TASK, with its own",
        " coordinator. You start them in dependency order. You never dispatch or record a",
        " step yourself.\n",
        "\n",
        'Loop. Repeat these steps in order until the only action left is "done":\n',
        "1. Instructions: run: orca-planner {globals} instructions {plan_id} --json\n",
        "2. Start tasks: for every task named by an action or a blocked entry, run:",
        " orca-planner {globals} orca start --task TASK --yes --json\n",
        "   It returns the receipt again when the task already has a workspace, so it never",
        " starts two. It refuses with workflow_gate while a task it depends on is unfinished:",
        " leave that one for a later round. Independent tasks run at the same time.\n",
        "3. Wait: run: orca orchestration check --wait --types handoff --timeout-ms 600000",
        " --json\n",
        "   A task coordinator reports there. On a report or a timeout, repeat from step 1.\n",
        "\n",
        "When done: merge the branch of every task that no other task depends on into this",
        " workspace's branch, one at a time, in plan order: git merge BRANCH (each receipt",
        " names its branch).\n",
        _CONFLICTS,
        "After the last merge, run the checks the tasks' evidence names: merges without a",
        " conflict can still break each other. Fix what broke and commit.\n",
        "Then report the branches, each conflict and how you resolved it. Never merge into main,",
        " and do not push or open a pull request unless the plan asks for it.\n",
        "\n",
        _ESCALATE,
    )
)

_TASK_TEMPLATE: Final = "".join(
    (
        "=== ORCA-PLANNER TASK COORDINATOR (coordinator_prompt@5) ===\n",
        "You are the coordinator of task {task_id} of plan {plan_id}. Run this task to the end",
        " yourself: no human is in the loop. Other tasks have their own coordinators: never",
        " start, dispatch or record them.\n",
        "\n",
        _STORE,
        "{merge}",
        "Orca Run:\n",
        "- If you have no Orca Run for task {task_id} yet, create one with: orca",
        ' orchestration run-create --objective "task {task_id}" --environment local --json\n',
        "  The Run is bound to you. Its ID is the RUN_ID used below.\n",
        "- If you already created one (after a restart or a context reset), resume it with:",
        " orca orchestration run-use --id RUN_ID --environment local --json\n",
        "  Never create a second Run.\n",
        "\n",
        "Loop. Repeat these steps in order until no action and no blocked entry names task",
        " {task_id}:\n",
        "1. Instructions: run: orca-planner {globals} instructions {plan_id} --json\n",
        "   Act only on the actions whose task is {task_id}.\n",
        "2. Dispatch: dispatch ready steps. For each dispatch action, run the orca-planner",
        ' orca dispatch command it shows: put {globals} after "orca-planner", replace',
        ' <run-id> with your RUN_ID, and add "--placement current" before "--yes". Workers then',
        " run in this workspace's own worktree, so a step sees the files earlier steps made",
        " and no extra checkout is created. Only when dispatch refuses with",
        ' placement_outside_project, use "--placement child" for that step.\n',
        "   Dispatch every ready step now, with at most four workers running; start the rest as",
        " those report. They share one set of files, and each worker locks the files it",
        " changes: `orca-planner {globals} step locks {task_id}` shows who holds what. A step",
        " refused with workflow_gate waits for a later round.\n",
        "3. End turn: when no ready step is left to dispatch and a worker is running, end your",
        " turn. Orca wakes you with worker_done when a worker reports.\n",
        "   With no worker running, nothing wakes you. When a blocked entry of this task waits for",
        " another task, run: orca orchestration check --wait --timeout-ms 120000 --json\n",
        "   Then repeat from step 1.\n",
        "4. On worker_done: build evidence.json from the worker's report (outputs keyed by",
        " output name, evidence keyed by criterion), then record the result with:",
        " orca-planner {globals} step complete TASK STEP ASSIGNMENT evidence.json --yes\n",
        "   or, when the worker failed: orca-planner {globals} step fail TASK STEP ASSIGNMENT",
        ' "REASON" --yes\n',
        "   Either one releases the worker's locks. A worker that failed may leave half-made",
        " edits: commit or restore exactly those files before you retry the step.\n",
        "   Then repeat from step 1.\n",
        "\n",
        _DECIDE,
        "Worker questions: answer every question a worker asks (ask) from the plan, the step",
        " brief and the evidence already recorded.\n",
        _ESCALATE,
        "Delivery: commit all finished work on this workspace's branch, so a task that depends",
        " on this one can merge it. Never merge into main, and do not push or open a pull",
        " request unless the task asks for it.\n",
        "{report}",
    )
)


@dataclass(frozen=True, slots=True)
class Predecessor:
    """A finished task this one depends on, and the branch that holds its work, if any."""

    task_id: str
    branch: str | None


def _merge_section(predecessors: tuple[Predecessor, ...], options: str) -> str:
    if not predecessors:
        return ""
    lines = ["Before you dispatch anything, bring in the work this task depends on:\n"]
    for item in predecessors:
        if item.branch is None:
            lines.append(
                f"- task {item.task_id}: no branch of this repository is recorded. Check that "
                "the outputs its evidence names are readable.\n"
            )
        else:
            lines.append(f"- task {item.task_id}: git merge {shlex.quote(item.branch)}\n")
    lines.append(
        "A merge of work already here does nothing. Finish every merge before step 1.\n"
        + _CONFLICTS.format(globals=options)
        + "\n"
    )
    return "".join(lines)


def global_options(*, store: str, project: str, backend: PromptBackend) -> str:
    """Return the orca-planner global options that point at the shared store and project."""
    options: str = f"--store {shlex.quote(store)} --project {shlex.quote(project)}"
    if backend == "sqlite":
        return f"--backend sqlite {options}"
    return options


def render_coordinator_prompt(
    plan_id: str, store: str, project: str, backend: PromptBackend
) -> str:
    """Render the coordinator prompt ``coordinator_prompt@5``.

    The output is deterministic: the same inputs always give byte-identical text. Its first
    line is the preamble marker, every orca-planner command line carries the global
    ``--store`` and ``--project`` options, and it ends with exactly one newline.

    Args:
        plan_id: The ID of the plan the workspace coordinates.
        store: Absolute path of the shared plan store.
        project: Absolute path of the project root.
        backend: Storage backend of the store.

    Returns:
        The rendered prompt text.
    """
    return (
        _TEMPLATE.format(
            plan_id=plan_id,
            store=store,
            project=project,
            backend=backend,
            globals=global_options(store=store, project=project, backend=backend),
        ).rstrip("\n")
        + "\n"
    )


def render_task_prompt(
    plan_id: str,
    task_id: str,
    store: str,
    project: str,
    backend: PromptBackend,
    *,
    predecessors: tuple[Predecessor, ...] = (),
    report_to: str | None = None,
) -> str:
    """Render the prompt of the coordinator of one task's workspace; deterministic.

    Args:
        plan_id: The ID of the plan the task belongs to.
        task_id: The task the workspace coordinates.
        store: Absolute path of the shared plan store.
        project: Absolute path of the project root.
        backend: Storage backend of the store.
        predecessors: The tasks it depends on, whose work it merges first.
        report_to: Terminal of the plan coordinator to tell when the task is done.

    Returns:
        The rendered prompt text, ending with exactly one newline.
    """
    report = ""
    if report_to is not None:
        report = (
            "When the task is finished and committed, tell the plan coordinator once: orca "
            f"orchestration send --to {shlex.quote(report_to)} --type handoff --subject "
            f'"task {task_id} done" --body "BRANCH and a short result"\n'
        )
    fields = {
        "plan_id": plan_id,
        "task_id": task_id,
        "store": store,
        "project": project,
        "backend": backend,
        "globals": global_options(store=store, project=project, backend=backend),
    }
    return (
        _TASK_TEMPLATE.format(
            **fields, merge=_merge_section(predecessors, fields["globals"]), report=report
        ).rstrip("\n")
        + "\n"
    )
