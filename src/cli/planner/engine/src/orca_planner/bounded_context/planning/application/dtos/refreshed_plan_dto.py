"""What refreshing a plan from its workflows changed, task by task."""

from typing import Literal

from orca_planner.utils import FrozenObject


class RefreshedTaskDto(FrozenObject):
    id: str
    outcome: Literal["updated", "unchanged", "skipped"]
    workflow: str | None = None
    # The steps and decisions that got new content.
    changed: tuple[str, ...] = ()
    # The ones whose workflow text differs, but that already ran or are running.
    kept: tuple[str, ...] = ()
    reason: str | None = None  # why a skipped task was left as it is


class RefreshedPlanDto(FrozenObject):
    id: str
    outcome: Literal["updated", "unchanged", "preview"]
    tasks: tuple[RefreshedTaskDto, ...]
