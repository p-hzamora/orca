"""What deleting a task removed, or would remove."""

from typing import Literal

from orca_planner.utils import FrozenObject


class DeletedTaskDto(FrozenObject):
    """Counts mean "removed by this call"; a repeat after a crash reports what was left."""

    task_id: str
    evidence_files: int
    pins: int
    runs: int
    plan_id: str | None = None  # the plan it was taken out of
    # Tasks that only waited for it to finish, and no longer do.
    waited_by: tuple[str, ...] = ()
    receipt: bool = False  # it had a workspace of its own, which stays open
    outcome: Literal["deleted", "planned"]
