import asyncio
import re
from pathlib import Path
from typing import Annotated, cast

import typer

from orca_planner.bounded_context.planning.application.dtos.step_dto import default_agent
from orca_planner.bounded_context.planning.application.handlers.commands.bind_plan_handler import (
    BindPlan,
)
from orca_planner.bounded_context.planning.application.handlers.commands.compile_plan_handler import (
    CompilePlan,
)
from orca_planner.bounded_context.planning.application.handlers.commands.create_plan_handler import (
    CreatePlan,
)
from orca_planner.bounded_context.planning.application.handlers.commands.create_plan_with_task_handler import (
    CreatePlanWithTask,
)
from orca_planner.bounded_context.planning.application.handlers.commands.delete_plan_handler import (
    DeletePlan,
)
from orca_planner.bounded_context.planning.application.handlers.commands.edit_plan_handler import (
    EditPlan,
)
from orca_planner.bounded_context.planning.application.handlers.commands.halt_plan_handler import (
    HaltPlan,
)
from orca_planner.bounded_context.planning.application.handlers.commands.refresh_plan_handler import (
    RefreshPlan,
)
from orca_planner.bounded_context.planning.application.handlers.commands.unbind_plan_handler import (
    UnbindPlan,
)
from orca_planner.bounded_context.planning.application.handlers.queries.list_plans_handler import (
    ListPlans,
)
from orca_planner.bounded_context.planning.application.handlers.queries.show_plan_handler import (
    ShowPlan,
)
from orca_planner.interfaces.cli.bootstrap import CliState
from orca_planner.interfaces.cli.documents import document, pairs
from orca_planner.interfaces.cli.errors import ConfirmationRequired, InvalidUsage
from orca_planner.interfaces.cli.options import JsonOption, PreviewYesOption, YesOption
from orca_planner.interfaces.cli.output import emit
from orca_planner.interfaces.cli.responses.deleted_plan_response import DeletedPlanResponse
from orca_planner.interfaces.cli.responses.plan_response import (
    DefaultAgentResponse,
    PlanListResponse,
    PlanResponse,
)
from orca_planner.interfaces.cli.responses.refreshed_plan_response import (
    RefreshedPlanResponse,
    describe_refreshed,
)
from orca_planner.interfaces.cli.responses.workspace_response import (
    UnboundPlanResponse,
    WorkspaceReceiptResponse,
    workspace_text,
)

plan_app = typer.Typer(no_args_is_help=True)


def _agent_line(label: str, agent: DefaultAgentResponse | None) -> list[str]:
    if agent is None:
        return []
    effort = f", effort {agent.effort}" if agent.effort else ""
    return [f"{label}: {agent.model or 'project default'}{effort}"]


def describe(plan: PlanResponse) -> str:
    policy = "human in the loop" if plan.hitl else "no human in the loop"
    kind = "open" if plan.open else "compiled"
    overlap = ", same-file tasks run in parallel" if plan.parallel_tasks else ""
    count = len(plan.order)
    noun = "task" if count == 1 else "tasks"
    lines = [
        f"Plan {plan.id} ({plan.outcome})",
        *([f"Name: {plan.name}"] if plan.name else []),
        *([f"Description: {plan.description}"] if plan.description else []),
        f"{count} {noun}, {policy}, {kind}{overlap}; done: {'yes' if plan.done else 'no'}",
        *(["Stopped: no step starts until 'plan resume'"] if plan.stopped else []),
        *_agent_line("Default coordinator", plan.coordinator),
        *_agent_line("Default step worker", plan.worker),
    ]
    if not plan.order:
        return "\n".join(
            [
                *lines,
                "",
                f"No tasks yet. Add one: orca-planner task create TASK_ID REQUEST_FILE "
                f"--plan {plan.id} --workflow NAME --yes",
            ]
        )
    lines += ["", "Order: " + ", ".join(plan.order)]
    for link in plan.links:
        outputs = f": {', '.join(link.outputs)}" if link.outputs else ""
        lines.append(f"{link.from_task} -> {link.to_task} [{link.mode}]{outputs}")
    lines += ["", "Ready steps: " + (", ".join(plan.ready) or "none")]
    for task_id, task in plan.tasks.items():
        state = "finished" if task.finished else task.next_step
        lines += ["", f"{task_id} [{task.workflow}] ({state})"]
        for key, step in task.steps.items():
            waiting = f", waiting on {list(step.blockers)}" if step.blockers else ""
            lines.append(f"  {key}: {step.status}{waiting}")
    return "\n".join(lines)


@plan_app.command()
def compile(
    ctx: typer.Context,
    file: Path,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Validate a plan file, create every task in it and record the links."""
    command = CompilePlan(text=document(file), base=file.parent)
    dto = asyncio.run(cast(CliState, ctx.obj).build().compile_plan.handle(command))
    emit(PlanResponse.from_dto(dto), describe)


@plan_app.command()
def edit(
    ctx: typer.Context,
    plan_id: str,
    name: Annotated[str | None, typer.Option(help="New name; an empty value clears it.")] = None,
    description: Annotated[
        str | None, typer.Option(help="New description; an empty value clears it.")
    ] = None,
    hitl: Annotated[
        bool | None,
        typer.Option(
            "--hitl/--no-hitl",
            help="Put a person in the loop for every task of the plan or not. Refused once a "
            "task has a claim, evidence or a decision, and for --no-hitl while a decision "
            "has no resolve rule and no agent.",
        ),
    ] = None,
    parallel_tasks: Annotated[
        bool | None,
        typer.Option(
            "--parallel-tasks/--no-parallel-tasks",
            help="Let tasks that write the same files run at the same time, each in its own "
            "worktree (`orca start`); the coordinator merges them and resolves conflicts.",
        ),
    ] = None,
    coordinator_model: Annotated[
        str | None,
        typer.Option(
            "--coordinator-model",
            help="Default model of the plan and task coordinators; an empty value clears it.",
        ),
    ] = None,
    coordinator_effort: Annotated[
        str | None,
        typer.Option(
            "--coordinator-effort",
            help="Effort of the default coordinator; an empty value clears it.",
        ),
    ] = None,
    worker_model: Annotated[
        str | None,
        typer.Option(
            "--worker-model",
            help="Default model of the steps that name no worker; an empty value clears it.",
        ),
    ] = None,
    worker_effort: Annotated[
        str | None,
        typer.Option(
            "--worker-effort",
            help="Effort of the default step worker; an empty value clears it.",
        ),
    ] = None,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Edit an open plan: its name, description, human-in-the-loop and parallel-tasks settings, and
    its default agents. Omitted options keep their value and the plan ID never changes.
    `--hitl`/`--no-hitl` applies to every task of the plan. A new default model drops the old
    effort. A compiled plan takes only new default agents. Repeating an edit returns `unchanged`."""
    agents = (coordinator_model, coordinator_effort, worker_model, worker_effort)
    if all(value is None for value in (name, description, hitl, parallel_tasks, *agents)):
        raise InvalidUsage(
            "Nothing to edit: pass --name, --description, --hitl/--no-hitl, "
            "--parallel-tasks/--no-parallel-tasks, --coordinator-model, --coordinator-effort, "
            "--worker-model or --worker-effort."
        )
    handlers = cast(CliState, ctx.obj).build()
    dto = asyncio.run(
        handlers.edit_plan.handle(
            EditPlan(
                plan_id=plan_id,
                name=name,
                description=description,
                hitl=hitl,
                parallel_tasks=parallel_tasks,
                coordinator_model=coordinator_model,
                coordinator_effort=coordinator_effort,
                worker_model=worker_model,
                worker_effort=worker_effort,
            )
        )
    )
    emit(PlanResponse.from_dto(dto), describe)


@plan_app.command()
def refresh(
    ctx: typer.Context,
    plan_id: str,
    preview: Annotated[
        bool, typer.Option("--preview", help="Only show what would change; save nothing.")
    ] = False,
    yes: Annotated[bool, typer.Option("--yes", "-y", help="Apply the change.")] = False,
    machine: JsonOption = False,
) -> None:
    """Bring the saved edits of the plan's workflows and steps into its tasks. A task nothing
    started on is rebuilt from the latest version of its workflow. A started one gets the new
    text of the steps that have not run; it is skipped, with the reason, when the workflow's
    graph changed. Steps that ran, and models chosen with `step agent`, stay as they are."""
    if not preview and not yes:
        raise ConfirmationRequired(
            "Refreshing a plan changes its tasks: repeat with --yes, or use --preview."
        )
    handlers = cast(CliState, ctx.obj).build()
    dto = asyncio.run(handlers.refresh_plan.handle(RefreshPlan(plan_id=plan_id, preview=preview)))
    emit(RefreshedPlanResponse.model_validate(dto), describe_refreshed)


@plan_app.command()
def show(
    ctx: typer.Context,
    plan_id: str,
    mermaid: Annotated[
        bool, typer.Option("--mermaid", help="Print only the Mermaid diagram of the links.")
    ] = False,
    machine: JsonOption = False,
) -> None:
    """Show the plan: order, links, readiness across tasks and every task's steps."""
    dto = asyncio.run(cast(CliState, ctx.obj).build().show_plan.handle(ShowPlan(plan_id=plan_id)))
    response = PlanResponse.from_dto(dto)
    if mermaid and not machine:
        typer.echo(response.mermaid, nl=False)
        return
    emit(response, describe)


@plan_app.command()
def create(
    ctx: typer.Context,
    plan_id: str,
    request_file: Annotated[
        Path | None,
        typer.Argument(
            help="Request document. With it the plan gets one task named PLAN_ID; without it "
            "the plan starts empty."
        ),
    ] = None,
    *,
    hitl: Annotated[
        bool,
        typer.Option(
            "--hitl/--no-hitl",
            help="Required: put a person in the loop for every task of the plan or not "
            "(approvals and open decisions wait for them, or pass on evidence).",
        ),
    ],
    workflow: Annotated[
        str | None,
        typer.Option(help="Build the task from WORKFLOW or WORKFLOW@VERSION. Needs REQUEST_FILE."),
    ] = None,
    param: Annotated[
        list[str] | None,
        typer.Option(help="NAME=VALUE for a workflow parameter. Needs REQUEST_FILE."),
    ] = None,
    name: Annotated[str | None, typer.Option(help="Plan name; an empty value means unset.")] = None,
    description: Annotated[
        str | None, typer.Option(help="Plan description; an empty value means unset.")
    ] = None,
    parallel_tasks: Annotated[
        bool,
        typer.Option(
            "--parallel-tasks/--no-parallel-tasks",
            help="Let tasks that write the same files run at the same time, each in its own "
            "worktree (`orca start`); the coordinator merges them and resolves conflicts. "
            "Default: they run in plan order.",
        ),
    ] = False,
    coordinator_model: Annotated[
        str | None,
        typer.Option(
            "--coordinator-model",
            help="Default model of the plan and task coordinators; an empty value clears it.",
        ),
    ] = None,
    coordinator_effort: Annotated[
        str | None,
        typer.Option(
            "--coordinator-effort",
            help="Effort of the default coordinator; an empty value clears it.",
        ),
    ] = None,
    worker_model: Annotated[
        str | None,
        typer.Option(
            "--worker-model",
            help="Default model of the steps that name no worker; an empty value clears it.",
        ),
    ] = None,
    worker_effort: Annotated[
        str | None,
        typer.Option(
            "--worker-effort",
            help="Effort of the default step worker; an empty value clears it.",
        ),
    ] = None,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Create an open plan. Without REQUEST_FILE the plan is empty and tasks are added later
    with `task create`; with it the plan has one task, named PLAN_ID, built from the request.
    Repeating it with the same settings returns `unchanged`; another `--hitl`,
    `--parallel-tasks`, `--name`, `--description` or default agent is `plan_exists`, so
    repeat it with the name a named plan already has."""
    coordinator = default_agent(coordinator_model, coordinator_effort)
    worker = default_agent(worker_model, worker_effort)
    handlers = cast(CliState, ctx.obj).build()
    if request_file is None:
        if workflow is not None or param:
            raise InvalidUsage("--workflow and --param need a REQUEST_FILE.")
        dto = asyncio.run(
            handlers.create_plan.handle(
                CreatePlan(
                    plan_id,
                    hitl,
                    name or "",
                    description or "",
                    parallel_tasks,
                    coordinator,
                    worker,
                )
            )
        )
    else:
        command = CreatePlanWithTask(
            plan_id,
            document(request_file),
            hitl,
            workflow,
            pairs(param, "--param"),
            name or "",
            description or "",
            parallel_tasks,
            coordinator,
            worker,
        )
        dto = asyncio.run(handlers.create_plan_with_task.handle(command))
    emit(PlanResponse.from_dto(dto), describe)


_WINDOWS_PATH = re.compile(r"[A-Za-z]:[\\/]")
_BAD = "--workspace must be an Orca worktree ID, <repoId>::<absolute path>, or an absolute path."


def check_workspace(workspace: str) -> None:
    """Refuse a `--workspace` value that is not an Orca worktree ID, `<id>::<path>` or a path.

    Orca owns the `<id>::<path>` form, so its path is not checked on disk; a plain absolute
    path must be an existing directory. Spaces are fine inside a path, never at its ends.
    """
    if not workspace or workspace != workspace.strip() or re.search(r"[\t\r\n]", workspace):
        raise InvalidUsage(_BAD)
    identifier, sep, path = workspace.partition("::")
    if sep:
        absolute = path.startswith("/") or _WINDOWS_PATH.match(path) is not None
        if not identifier or re.search(r"[\s/:]", identifier) or not absolute:
            raise InvalidUsage(_BAD)
    elif Path(workspace).is_absolute():
        if not Path(workspace).is_dir():
            raise InvalidUsage(f"--workspace {workspace!r} is not an existing directory.")
    elif _WINDOWS_PATH.match(workspace) is None and (
        "/" in workspace or any(c.isspace() for c in workspace)
    ):
        raise InvalidUsage(_BAD)


@plan_app.command()
def bind(
    ctx: typer.Context,
    plan_id: str,
    workspace: Annotated[
        str,
        typer.Option(
            help="The Orca workspace that coordinates the plan: its worktree ID (plain, or "
            "REPO_ID::ABSOLUTE_PATH as Orca prints it), or its absolute path."
        ),
    ],
    replace: Annotated[
        bool,
        typer.Option(
            "--replace",
            help="Move the plan here from its current workspace, and unbind the plan this "
            "workspace coordinated. Refused while a step of either plan is claimed.",
        ),
    ] = False,
    move_task: Annotated[
        list[str] | None,
        typer.Option(
            help="With --replace: point this task of the plan at --project too. Repeat for "
            "several. Refused when one has started in another project.",
        ),
    ] = None,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Record an Orca workspace as the plan's coordinator workspace, the receipt `orca start`
    saves, so that command returns it and opens no second workspace. Repeating it for the
    same workspace returns the receipt; another workspace is `plan_bound`, and a workspace
    that coordinates another plan is `workspace_bound`, unless `--replace` is given."""
    check_workspace(workspace)
    if move_task and not replace:
        raise InvalidUsage("--move-task needs --replace.")
    state = cast(CliState, ctx.obj)
    location = state.location()
    command = BindPlan(
        plan_id=plan_id,
        workspace=workspace,
        store=str(location.store),
        project=str(location.project),
        backend=location.backend,
        replace=replace,
        move_tasks=tuple(move_task or ()),
    )
    dto = asyncio.run(state.build().bind_plan.handle(command))
    emit(WorkspaceReceiptResponse.model_validate(dto), workspace_text)


def _unbound_text(result: UnboundPlanResponse) -> str:
    if result.workspace is None:
        return f"Plan {result.plan_id} has no workspace (unchanged)"
    return f"Plan {result.plan_id} unbound from {result.workspace}"


@plan_app.command()
def unbind(
    ctx: typer.Context,
    plan_id: str,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Forget the plan's coordinator workspace. The workspace and the plan stay as they are.
    Refused while a step of the plan is claimed (`plan_step_active`)."""
    state = cast(CliState, ctx.obj)
    dto = asyncio.run(state.build().unbind_plan.handle(UnbindPlan(plan_id=plan_id)))
    emit(UnboundPlanResponse.model_validate(dto), _unbound_text)


def _halt(ctx: typer.Context, plan_id: str, *, stopped: bool) -> None:
    handler = cast(CliState, ctx.obj).build().halt_plan
    dto = asyncio.run(handler.handle(HaltPlan(plan_id=plan_id, stopped=stopped)))
    emit(PlanResponse.from_dto(dto), describe)


@plan_app.command()
def stop(
    ctx: typer.Context, plan_id: str, yes: YesOption = False, machine: JsonOption = False
) -> None:
    """Let no step of the plan start: a claim, a dispatch and `orca start` are `plan_stopped`
    until `plan resume`. Agents that already run are not touched: a claimed step can still be
    completed, failed or released."""
    _halt(ctx, plan_id, stopped=True)


@plan_app.command()
def resume(
    ctx: typer.Context, plan_id: str, yes: YesOption = False, machine: JsonOption = False
) -> None:
    """Let the steps of a stopped plan start again. It starts no agent."""
    _halt(ctx, plan_id, stopped=False)


def _list_text(listing: PlanListResponse) -> str:
    if not listing.plans:
        return (
            "No plans yet. Create one with 'orca-planner plan create PLAN_ID "
            "--hitl|--no-hitl --yes'."
        )
    lines = []
    for plan in listing.plans:
        kind = "open" if plan.open else "sealed"
        policy = "hitl" if plan.hitl else "no-hitl"
        noun = "task" if plan.task_count == 1 else "tasks"
        title = ("  stopped" if plan.stopped else "") + (f"  {plan.name}" if plan.name else "")
        lines.append(
            f"{plan.plan_id}  {kind}  {policy}  {plan.task_count} {noun}  "
            f"{plan.finished_count} finished{title}"
        )
    return "\n".join(lines)


@plan_app.command(name="list")
def list_plans(ctx: typer.Context, machine: JsonOption = False) -> None:
    """List every plan with its kind, policy and how many of its tasks are finished."""
    dto = asyncio.run(cast(CliState, ctx.obj).build().list_plans.handle(ListPlans()))
    emit(PlanListResponse.model_validate(dto), _list_text)


def _deleted_text(response: DeletedPlanResponse) -> str:
    receipt = "workspace receipt removed" if response.receipt else "no workspace receipt"
    return (
        f"Deleted plan {response.plan_id}: {response.tasks} task(s), {response.links} link(s), "
        f"{response.evidence_files} evidence file(s), {response.pins} pin(s), "
        f"{response.runs} run record(s); {receipt}."
    )


@plan_app.command()
def delete(
    ctx: typer.Context,
    plan_id: str,
    force: Annotated[
        bool,
        typer.Option(
            "--force",
            help=(
                "Delete a plan that has tasks (finished or not) or a coordinator workspace. "
                "A claimed step is always refused."
            ),
        ),
    ] = False,
    yes: PreviewYesOption = False,
    machine: JsonOption = False,
) -> None:
    """Delete a plan with all its tasks: their events, evidence, the pins and run records
    that name them, and the plan's workspace receipt. Without --yes it lists what it would
    remove and exits 2. Repeating an interrupted delete finishes it."""
    dto = asyncio.run(
        cast(CliState, ctx.obj)
        .build()
        .delete_plan.handle(DeletePlan(id=plan_id, force=force, apply=yes))
    )
    if dto.outcome == "planned":
        raise ConfirmationRequired(
            f"Dry run, nothing was removed: deleting plan {dto.plan_id} would remove "
            f"{dto.tasks} task(s), {dto.links} link(s), {dto.evidence_files} evidence "
            f"file(s), {dto.pins} pin(s) and {dto.runs} run record(s)"
            f"{' and its workspace receipt' if dto.receipt else ''}.",
            metadata={
                "plan_id": dto.plan_id,
                "tasks": dto.tasks,
                "links": dto.links,
                "evidence_files": dto.evidence_files,
                "pins": dto.pins,
                "runs": dto.runs,
                "receipt": dto.receipt,
            },
        )
    emit(DeletedPlanResponse.model_validate(dto), _deleted_text)
