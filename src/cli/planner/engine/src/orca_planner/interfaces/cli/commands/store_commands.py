import asyncio
from pathlib import Path
from typing import Annotated, cast

import typer

from orca_planner.bounded_context.planning.application.handlers.commands.import_store_handler import (
    ImportStore,
)
from orca_planner.bounded_context.planning.application.handlers.queries.preview_store_import_handler import (
    PreviewStoreImport,
)
from orca_planner.interfaces.cli.bootstrap import CliState
from orca_planner.interfaces.cli.errors import ConfirmationRequired
from orca_planner.interfaces.cli.options import JsonOption
from orca_planner.interfaces.cli.output import emit
from orca_planner.interfaces.cli.responses.store_import_response import StoreImportResponse

store_app = typer.Typer(no_args_is_help=True)


def _text(response: StoreImportResponse) -> str:
    origin = f" of project {response.source_project}" if response.source_project else ""
    lines = [
        f"Imported {response.source}{origin}: "
        f"{response.plans_new} plan(s) and {response.tasks_new} task(s) added, "
        f"{response.plans_unchanged} plan(s) and {response.tasks_unchanged} task(s) already there.",
        f"{response.events} event(s), {response.evidence_files} evidence file(s) copied. "
        "The source store was not changed.",
    ]
    if response.unassigned_tasks:
        lines.append(
            f"{response.unassigned_tasks} task(s) have no project; they run in the folder of the "
            "invoking command. Set one with 'orca-planner task edit TASK_ID --project PATH'."
        )
    lines += [f"Skipped {c.kind} {c.id} ({c.reason})." for c in response.clashes]
    return "\n".join(lines)


@store_app.command("import")
def import_store(
    ctx: typer.Context,
    source: Annotated[
        Path,
        typer.Option(
            "--from",
            help="A project folder, its .orca-planner folder, or a plan store folder or database.",
        ),
    ],
    backend: Annotated[
        str | None,
        typer.Option(
            "--backend", help="Backend of the source: file or sqlite. Detected if absent."
        ),
    ] = None,
    skip_clashes: Annotated[
        bool,
        typer.Option(
            "--skip-clashes",
            help="Leave out plans and tasks whose ID exists with other content; import the rest.",
        ),
    ] = False,
    yes: Annotated[
        bool, typer.Option("--yes", "-y", help="Write the import. Without it, only preview.")
    ] = False,
    machine: JsonOption = False,
) -> None:
    """Copy the plans, tasks, events and evidence of another store into this one.

    A plan or task whose ID exists here with the same content is left as it is. One with other
    content is a clash: the import stops, writes nothing and lists them, unless --skip-clashes
    is given. The source is never modified or deleted.
    """
    state = cast(CliState, ctx.obj)
    if not yes:
        preview = asyncio.run(
            state.preview_store_import_handler(source, backend).handle(PreviewStoreImport())
        )
        raise ConfirmationRequired(
            f"Dry run, nothing was written: importing {source} would add "
            f"{preview.plans_new} plan(s) and {preview.tasks_new} task(s), with "
            f"{len(preview.clashes)} clash(es). Repeat with --yes to import.",
            metadata=preview.model_dump(mode="json"),
        )
    dto = asyncio.run(
        state.import_store_handler(source, backend).handle(ImportStore(skip_clashes=skip_clashes))
    )
    emit(StoreImportResponse.from_dto(dto, source=str(source)), _text)
