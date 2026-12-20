from typing import Literal

from pydantic import Field

from orca_planner.interfaces.cli.responses import Response


class EditedTaskResponse(Response):
    id: str
    plan_id: str
    outcome: Literal["edited", "unchanged"]
    workflow: str | None
    project: str | None = Field(default=None, exclude_if=lambda value: value is None)
