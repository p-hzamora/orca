import asyncio
import time
from pathlib import Path
from typing import Annotated, cast

import typer
from pydantic import TypeAdapter, ValidationError

from orca_planner.bounded_context.planning.application.dtos.step_dto import (
    EvidenceDto,
    StepSpecDto,
)
from orca_planner.bounded_context.planning.application.handlers.commands.workflow_handler import (
    ChooseWorker,
    ClaimStep,
    CompleteStep,
    FailStep,
    LockPaths,
    PutStep,
    ReleaseStep,
    RetryStep,
    SplitStep,
    UnlockPaths,
)
from orca_planner.bounded_context.planning.application.handlers.queries.show_task_handler import (
    ShowTask,
)
from orca_planner.bounded_context.planning.application.handlers.queries.step_brief_handler import (
    StepBrief,
)
from orca_planner.exceptions.planning_errors import PathsLocked
from orca_planner.interfaces.cli import evidence as evidence_options
from orca_planner.interfaces.cli.bootstrap import CliState
from orca_planner.interfaces.cli.commands.task_commands import apply
from orca_planner.interfaces.cli.documents import document
from orca_planner.interfaces.cli.errors import InvalidUsage
from orca_planner.interfaces.cli.options import AllowMissingOption, JsonOption, YesOption
from orca_planner.interfaces.cli.output import emit
from orca_planner.interfaces.cli.responses.brief_response import BriefResponse
from orca_planner.interfaces.cli.responses.task_response import (
    LockResponse,
    LocksResponse,
    TaskResponse,
)

step_app = typer.Typer(no_args_is_help=True)
LOCK_POLL_SECONDS = 1.0


@step_app.command()
def put(
    ctx: typer.Context,
    task_id: str,
    file: Path,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Create or replace a step of an unsealed task using a JSON spec."""
    try:
        spec = StepSpecDto.model_validate_json(document(file))
    except ValidationError as error:
        raise InvalidUsage(str(error)) from error
    apply(ctx, task_id, PutStep(spec=spec))


@step_app.command()
def split(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    file: Path,
    reason: Annotated[str, typer.Option(help="Why the step is split; kept with the task.")],
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Split a pending step into child steps from a JSON list of specs.

    Children start after the step's own prerequisites and may require each other. Together
    they must produce every output and cover every done-when check of the step; siblings
    that write the same paths lock each file while they change it. The step completes when
    all of its children do.
    """
    try:
        children = TypeAdapter(tuple[StepSpecDto, ...]).validate_json(document(file))
    except ValidationError as error:
        raise InvalidUsage(str(error)) from error
    apply(ctx, task_id, SplitStep(step_id=step_id, children=children, reason=reason))


@step_app.command()
def brief(ctx: typer.Context, task_id: str, step_id: str, machine: JsonOption = False) -> None:
    """The brief is the full message an executor receives, not a summary: the step's
    instructions plus the task's request, inputs, parameters and checks.

    Export it for a step, including the results of upstream steps.
    """
    query = StepBrief(task_id=task_id, step_id=step_id)
    dto = asyncio.run(cast(CliState, ctx.obj).build().step_brief.handle(query))
    emit(BriefResponse.model_validate(dto), lambda r: r.content)


@step_app.command()
def claim(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    assignment: str,
    worker: Annotated[str, typer.Option(help="Executor identity.")],
    allow_missing: AllowMissingOption = False,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Atomically claim a ready step with a unique, retry-safe assignment ID."""
    command = ClaimStep(
        step_id=step_id, assignment=assignment, worker=worker, allow_missing=allow_missing
    )
    apply(ctx, task_id, command)


@step_app.command()
def complete(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    assignment: str,
    file: Annotated[Path | None, typer.Argument(help="Evidence JSON; options add to it.")] = None,
    output: Annotated[
        list[str] | None,
        typer.Option("--output", help="NAME=VALUE for one declared output. Repeatable."),
    ] = None,
    check: Annotated[
        list[str] | None,
        typer.Option(
            "--check",
            help="N=NOTE for done-when check N as numbered in the brief, or TEXT=NOTE. Repeatable.",
        ),
    ] = None,
    gui: Annotated[
        list[str] | None,
        typer.Option("--gui", help="N=NOTE for GUI check N, or TEXT=NOTE. Repeatable."),
    ] = None,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Settle an assignment with its outputs and the evidence for each check.

    Give the evidence as a JSON file ({"outputs": {...}, "criteria": {...}}), as options, or
    both: options are laid over the file. With options, a check is named by its number in the
    brief's "Done when" list, so its text need not be copied. Every output and check must be
    covered; the error lists what is missing.
    """
    base: dict[str, dict[str, str]] = {}
    if file is not None:
        try:
            base = EvidenceDto.model_validate_json(document(file)).model_dump()
        except ValidationError as error:
            raise InvalidUsage(str(error)) from error
    elif not (output or check or gui):
        raise InvalidUsage("Give an evidence file or --output/--check options.")
    if output or check or gui:
        state = cast(CliState, ctx.obj).build()
        task = TaskResponse.model_validate(asyncio.run(state.show_task.handle(ShowTask(task_id))))
        if step := task.steps.get(step_id):  # an unknown step is reported by the task
            base = evidence_options.merge(
                base,
                step.spec,
                outputs=output or [],
                checks=check or [],
                gui=gui or [],
            )
    evidence = EvidenceDto.model_validate(base)
    apply(ctx, task_id, CompleteStep(step_id=step_id, assignment=assignment, evidence=evidence))


@step_app.command()
def agent(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    model: Annotated[
        str | None,
        typer.Option(help="Model that runs the step; an empty value goes back to the workflow's."),
    ] = None,
    effort: Annotated[
        str | None, typer.Option(help="Effort for that model; an empty value clears it.")
    ] = None,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Choose the model of one step in this task, until the step is claimed. The workflow and
    the step definition do not change, and `plan refresh` keeps the choice."""
    if model is None and effort is None:
        raise InvalidUsage("Give --model or --effort.")
    apply(ctx, task_id, ChooseWorker(step_id=step_id, model=model, effort=effort))


@step_app.command()
def fail(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    assignment: str,
    reason: str,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Record an unsuccessful attempt and keep dependent steps blocked."""
    apply(ctx, task_id, FailStep(step_id=step_id, assignment=assignment, reason=reason))


@step_app.command()
def retry(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    assignment: str,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Release a failed assignment for a fresh attempt."""
    apply(ctx, task_id, RetryStep(step_id=step_id, assignment=assignment))


@step_app.command()
def release(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    assignment: str,
    force: Annotated[
        bool,
        typer.Option(
            "--force",
            help="Cancel a claim that was given to an Orca worker. Stop that worker first: "
            "this does not.",
        ),
    ] = False,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Cancel a claim made by mistake: the step is pending again and the attempt counts as
    cancelled, not failed. The next claim needs a new assignment ID."""
    apply(ctx, task_id, ReleaseStep(step_id=step_id, assignment=assignment, force=force))


@step_app.command()
def lock(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    assignment: str,
    paths: Annotated[
        list[str],
        typer.Argument(
            help="Repository-relative files, folders or globs; `.` for all; @commit to commit."
        ),
    ],
    wait: Annotated[
        int,
        typer.Option(min=0, max=100, help="Seconds to wait for a step that holds them."),
    ] = 0,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Lock files of the shared worktree for a running step: all of them, or none.

    Other steps of the task cannot lock them until this step unlocks, completes or fails. A
    step that already holds files cannot wait for more, so two steps never block each other.
    """
    command = LockPaths(
        step_id=step_id, assignment=assignment, paths=tuple(paths), waiting=wait > 0
    )
    deadline = time.monotonic() + wait
    while True:
        try:
            return apply(ctx, task_id, command)
        except PathsLocked:
            if time.monotonic() >= deadline:
                raise
        time.sleep(LOCK_POLL_SECONDS)


@step_app.command()
def unlock(
    ctx: typer.Context,
    task_id: str,
    step_id: str,
    assignment: str,
    paths: Annotated[
        list[str] | None, typer.Argument(help="Locks to release; all of them when left out.")
    ] = None,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Release locks of a running step."""
    apply(
        ctx,
        task_id,
        UnlockPaths(step_id=step_id, assignment=assignment, paths=tuple(paths or ())),
    )


@step_app.command()
def locks(ctx: typer.Context, task_id: str, machine: JsonOption = False) -> None:
    """List the files locked in the task's worktree, and the step that holds each."""
    dto = asyncio.run(cast(CliState, ctx.obj).build().show_task.handle(ShowTask(task_id)))
    held = tuple(
        LockResponse(path=path, step=key, assignment=attempt.assignment, worker=attempt.worker)
        for key, step in TaskResponse.model_validate(dto).steps.items()
        if step.status == "claimed"
        for attempt in step.attempts[-1:]
        for path in attempt.locks
    )
    emit(
        LocksResponse(task_id=task_id, locks=held),
        lambda r: "\n".join(f"{x.path}  {x.step} ({x.assignment})" for x in r.locks) or "No locks.",
    )
