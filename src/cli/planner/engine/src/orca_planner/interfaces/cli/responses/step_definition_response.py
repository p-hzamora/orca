from typing import Literal

from orca_planner.interfaces.cli.responses import Response


class ParamResponse(Response):
    default: str | None
    description: str


class RequirementsResponse(Response):
    skills: tuple[str, ...]
    agents: tuple[str, ...]
    tools: tuple[str, ...] = ()


class OptionalToolResponse(Response):
    kind: Literal["skill", "agent", "tool"]
    name: str
    use: str
    otherwise: str


class WorkerResponse(Response):
    model: str | None = None
    effort: str | None = None


class StepDefinitionResponse(Response):
    id: str
    version: int
    kind: Literal["task", "decision", "approval"]
    description: str
    prompt: str
    inputs: tuple[str, ...]
    outputs: tuple[str, ...]
    writes: tuple[str, ...]
    reads_forbidden: tuple[str, ...]
    requires: RequirementsResponse
    optional: tuple[OptionalToolResponse, ...] = ()
    params: dict[str, ParamResponse]
    done_when: tuple[str, ...]
    profile: str | None = None
    worker: WorkerResponse | None = None
    implements: str | None = None
    variant: str | None = None


class CapabilityReportResponse(Response):
    checked: bool
    missing_skills: tuple[str, ...]
    missing_agents: tuple[str, ...]
    note: str


class StepDefinitionEntryResponse(Response):
    step: StepDefinitionResponse
    layer: str
    versions: tuple[int, ...]
    pinned_by: tuple[str, ...]
    capabilities: CapabilityReportResponse
    outcome: Literal["created", "saved", "versioned", "unchanged", "current", "valid"]
    gaps: tuple[str, ...] = ()
    owner: str | None = None


class StepDefinitionListResponse(Response):
    steps: tuple[StepDefinitionEntryResponse, ...]


class BriefTextResponse(Response):
    ref: str
    content: str


class DeletedResponse(Response):
    id: str
    layer: str
    versions: tuple[int, ...]
    forgotten_pins: tuple[str, ...]


class WorkflowUseResponse(Response):
    workflow: str
    uses: str
    project: str | None


class DeletePreviewResponse(Response):
    id: str
    layer: str
    versions: tuple[int, ...]
    workflows: tuple[WorkflowUseResponse, ...]
    tasks: tuple[str, ...]


def describe_delete_preview(response: DeletePreviewResponse) -> str:
    versions = ", ".join(f"{response.id}@{v}" for v in response.versions)
    lines = [f"Would delete {versions} from the {response.layer} workflow store."]
    lines += [
        f"{use.workflow} uses {use.uses}" + (f" ({use.project})" if use.project else "")
        for use in response.workflows
    ]
    if response.workflows:
        lines.append("Refused while a workflow uses it: delete or edit those first.")
    elif response.tasks:
        lines.append(f"Needs --force; tasks keep their own copy: {', '.join(response.tasks)}.")
    return "\n".join(lines)


def describe_deleted(response: DeletedResponse) -> str:
    versions = ", ".join(f"{response.id}@{v}" for v in response.versions)
    text = f"Deleted {versions} from the {response.layer} workflow store."
    if response.forgotten_pins:
        text += f" Tasks that pinned it keep their steps: {', '.join(response.forgotten_pins)}."
    return text


class LatestResponse(Response):
    id: str
    version: int
    latest: int
    is_latest: bool
    label: str


class PrunedResponse(Response):
    layer: str
    removed: tuple[str, ...]
    kept: dict[str, tuple[str, ...]]


def describe_pruned(response: PrunedResponse) -> str:
    lines = [
        f"Removed {', '.join(response.removed)} from the {response.layer} workflow store."
        if response.removed
        else f"Nothing to remove from the {response.layer} workflow store."
    ]
    lines += [f"Kept {ref}: used by {', '.join(users)}." for ref, users in response.kept.items()]
    return "\n".join(lines)
