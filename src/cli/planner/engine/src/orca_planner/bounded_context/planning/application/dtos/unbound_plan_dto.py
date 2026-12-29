from typing import Literal

from orca_planner.utils import FrozenObject


class UnboundPlanDto(FrozenObject):
    plan_id: str
    workspace: str | None  # the workspace it was bound to
    outcome: Literal["unbound", "unchanged"]
