from typing import Literal

from orca_planner.interfaces.cli.responses import Response


class RefreshedTaskResponse(Response):
    id: str
    outcome: Literal["updated", "unchanged", "skipped"]
    workflow: str | None
    changed: tuple[str, ...]
    kept: tuple[str, ...]
    reason: str | None


class RefreshedPlanResponse(Response):
    id: str
    outcome: Literal["updated", "unchanged", "preview"]
    tasks: tuple[RefreshedTaskResponse, ...]


def describe_refreshed(response: RefreshedPlanResponse) -> str:
    lines = [f"Plan {response.id} ({response.outcome})"]
    for task in response.tasks:
        line = f"{task.id} [{task.workflow or 'no workflow'}]: {task.outcome}"
        if task.changed:
            line += f"; new content: {', '.join(task.changed)}"
        if task.kept:
            line += f"; already ran, left as it was: {', '.join(task.kept)}"
        if task.reason:
            line += f"; {task.reason}"
        lines.append(line)
    return "\n".join(lines)
