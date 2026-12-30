from pathlib import Path
from typing import Annotated

import typer

from orca_planner.bounded_context.workflow.application.handlers.workflow_handlers import (
    CreateWorkflow,
    DeleteWorkflow,
    EditWorkflow,
)
from orca_planner.interfaces.cli.bootstrap import build_workflows
from orca_planner.interfaces.cli.commands.step_definition_commands import (
    FromOption,
    LayerOption,
    NewVersionOption,
    UserOption,
    edit_text,
    split_ref,
)
from orca_planner.interfaces.cli.commands.task_commands import ExpandOption, check_expand
from orca_planner.interfaces.cli.documents import document
from orca_planner.interfaces.cli.errors import ConfirmationRequired, InvalidUsage
from orca_planner.interfaces.cli.options import JsonOption, YesOption
from orca_planner.interfaces.cli.output import emit
from orca_planner.interfaces.cli.responses.step_definition_response import (
    DeletedResponse,
    DeletePreviewResponse,
    describe_delete_preview,
    describe_deleted,
)
from orca_planner.interfaces.cli.responses.workflow_response import (
    BundleResponse,
    WorkflowEntryResponse,
    WorkflowListResponse,
)

workflow_app = typer.Typer(no_args_is_help=True)

SKELETON = """# Every node runs a step definition from your workflow store: add them first with
# `orca-planner step-definition create`.
id: {workflow_id}
description: One line saying what this workflow delivers.
params: {{}}
diagram: |
  flowchart TD
    first[First step] --> second[Second step]
nodes:
  first: {{uses: first-step@1}}
  second: {{uses: second-step@1}}
"""


def describe(entry: WorkflowEntryResponse) -> str:
    workflow = entry.workflow
    lines = [
        f"{workflow.id}@{workflow.version} [{workflow.status}] "
        f"({entry.outcome}, {entry.layer or 'file'})",
        workflow.description,
        f"Nodes: {len(workflow.nodes)}",
    ]
    if entry.versions:
        lines.append(f"Versions: {', '.join(map(str, entry.versions))}")
    if entry.needs_human:
        lines.append(f"Decisions a person settles (needs --hitl): {', '.join(entry.needs_human)}")
    if entry.missing_skills or entry.missing_agents:
        lines.append(
            f"Missing: skills {list(entry.missing_skills)}, agents {list(entry.missing_agents)}"
        )
    stats = entry.stats
    if stats.started:
        lines.append(
            f"Runs: {stats.started} started, {stats.finished} finished, {stats.passed} passed "
            f"verify, {stats.failed_attempts} failed attempts"
        )
    lines += [
        f"Role node {key}: {node.uses} variant {node.variant}"
        for key, node in workflow.nodes.items()
        if node.variant is not None
    ]
    lines += [f"Warning: {w}" for w in entry.warnings]
    return "\n".join(lines)


def _emit(entry: object) -> None:
    emit(WorkflowEntryResponse.model_validate(entry), describe)


@workflow_app.command()
def create(
    workflow_id: str,
    source: FromOption = None,
    user: UserOption = False,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Add a new workflow to the project (or user) workflow store as draft version 1."""
    text = edit_text(source, SKELETON.format(workflow_id=workflow_id))
    layer = "user" if user else "project"
    _emit(build_workflows().create(CreateWorkflow(text, layer, workflow_id)))


@workflow_app.command()
def edit(
    ref: Annotated[
        str, typer.Argument(help="WORKFLOW_ID (its latest version) or WORKFLOW_ID@VERSION.")
    ],
    source: FromOption = None,
    user: UserOption = False,
    new_version: NewVersionOption = False,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Change a workflow in place; a tested one is a draft again. Refused when it would break a
    workflow that uses it. Tasks keep the copy they were built from until `plan refresh`."""
    service = build_workflows()
    text = document(source) if source else edit_text(None, service.document(ref))
    workflow_id, version = split_ref(ref)
    layer = "user" if user else "project"
    _emit(service.edit(EditWorkflow(workflow_id, text, layer, version, new_version)))


@workflow_app.command()
def delete(
    ref: Annotated[str, typer.Argument(help="WORKFLOW_ID (every version) or WORKFLOW_ID@VERSION.")],
    user: LayerOption = False,
    force: Annotated[
        bool,
        typer.Option(
            "--force", help="Delete even if tasks pin it; they keep their own copy of the steps."
        ),
    ] = False,
    preview: Annotated[
        bool,
        typer.Option("--preview", help="Only show what uses it, and what uses that in turn."),
    ] = False,
    yes: Annotated[bool, typer.Option("--yes", "-y", help="Delete it.")] = False,
    machine: JsonOption = False,
) -> None:
    """Delete a workflow from the project (or user) workflow store. Refused while another
    workflow uses it, or while tasks pin it unless --force."""
    if not preview and not yes:
        raise ConfirmationRequired("Deleting a workflow: repeat with --yes, or use --preview.")
    workflow_id, version = split_ref(ref)
    layer = "user" if user else "project"
    command = DeleteWorkflow(workflow_id, version, layer, force)
    if preview:
        found = build_workflows().preview_delete(command)
        emit(DeletePreviewResponse.model_validate(found), describe_delete_preview)
        return
    deleted = build_workflows().delete(command)
    emit(DeletedResponse.model_validate(deleted), describe_deleted)


@workflow_app.command()
def show(
    ref: Annotated[str, typer.Argument(help="WORKFLOW_ID or WORKFLOW_ID@VERSION.")],
    mermaid: Annotated[
        bool, typer.Option("--mermaid", help="Print only the Mermaid diagram.")
    ] = False,
    expand: ExpandOption = None,
    machine: JsonOption = False,
) -> None:
    """Show a workflow, the step definitions it pins and what it needs to run."""
    wanted = tuple(expand or ())
    entry = WorkflowEntryResponse.model_validate(build_workflows().show(ref, wanted))
    check_expand(wanted, entry.paths)
    if mermaid and not machine:
        typer.echo(entry.mermaid, nl=False)
        return
    emit(entry, lambda r: describe(r) + "\n\n" + r.mermaid)


@workflow_app.command("list")
def list_workflows(
    status: Annotated[
        str | None, typer.Option(help="Only workflows whose latest version has this status.")
    ] = None,
    machine: JsonOption = False,
) -> None:
    """List the latest version of every workflow across the workflow stores."""
    if status not in (None, "draft", "tested"):
        raise InvalidUsage("--status must be draft or tested.")
    entries = [e for e in build_workflows().list() if status in (None, e.workflow.status)]
    emit(
        WorkflowListResponse(
            workflows=tuple(WorkflowEntryResponse.model_validate(e) for e in entries)
        ),
        lambda r: (
            "\n".join(
                f"{e.workflow.id}@{e.workflow.version}\t{e.layer}\t{e.workflow.status}\t"
                f"{e.workflow.description}"
                for e in r.workflows
            )
            or "No workflows."
        ),
    )


@workflow_app.command()
def validate(
    source: Annotated[str, typer.Argument(help="A workflow FILE, or WORKFLOW[@VERSION].")],
    machine: JsonOption = False,
) -> None:
    """Check a workflow file, or a saved workflow, against the step definitions in the workflow store."""
    service = build_workflows()
    if Path(source).is_file():
        _emit(service.validate(document(Path(source))))
    else:
        _emit(service.validate(service.document(source)))


@workflow_app.command()
def promote(
    ref: Annotated[str, typer.Argument(help="WORKFLOW_ID@VERSION to mark as tested.")],
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Mark a version tested; needs a task from it that finished and passed verify."""
    _emit(build_workflows().promote(ref))


def _bundle_text(bundle: BundleResponse) -> str:
    verb = {"exported": "Exported", "imported": "Imported", "unchanged": "Already present:"}
    items = [*bundle.workflows, *bundle.steps]
    lines = [f"{verb[bundle.outcome]} {', '.join(items)}"]
    if bundle.outcome == "imported":
        lines.append(f"Added: {', '.join(bundle.added)}")
    return "\n".join(lines)


@workflow_app.command("export")
def export_bundle(
    ref: Annotated[str, typer.Argument(help="WORKFLOW_ID or WORKFLOW_ID@VERSION.")],
    output: Annotated[Path, typer.Option("--output", "-o", help="Bundle file to write.")],
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Write a workflow version and every step definition version it pins to a bundle file."""
    bundle = build_workflows().export(ref)
    try:
        output.write_text(bundle.content, encoding="utf-8")
    except OSError as error:
        raise InvalidUsage(f"Cannot write {output}: {error.strerror}.") from error
    emit(BundleResponse.model_validate(bundle.model_dump()), _bundle_text)


@workflow_app.command("import")
def import_bundle(
    file: Path,
    user: UserOption = False,
    yes: YesOption = False,
    machine: JsonOption = False,
) -> None:
    """Add a bundle's workflows and step definitions to the project (or user) workflow store.

    Versions already present with the same content are skipped. If any version exists with
    different content, nothing is imported.
    """
    bundle = build_workflows().import_bundle(document(file), "user" if user else "project")
    emit(BundleResponse.model_validate(bundle.model_dump()), _bundle_text)
