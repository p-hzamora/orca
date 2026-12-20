from typing import Literal, Self

from orca_planner.bounded_context.planning.domain.services.store_import import Verdict
from orca_planner.utils import FrozenObject


class ClashDto(FrozenObject):
    kind: Literal["plan", "task"]
    id: str
    reason: Literal["different_content", "different_plan", "member_clash", "plan_clash"]
    source_project: str | None = None
    existing_project: str | None = None

    @classmethod
    def from_verdict(cls, verdict: Verdict) -> Self:
        assert verdict.reason is not None  # only a clash is turned into a ClashDto
        return cls(
            kind=verdict.kind,
            id=verdict.id,
            reason=verdict.reason,
            source_project=verdict.incoming_project,
            existing_project=verdict.existing_project,
        )


class StoreImportDto(FrozenObject):
    outcome: Literal["planned", "imported"]
    source_project: str | None = None
    plans_new: int = 0
    plans_unchanged: int = 0
    tasks_new: int = 0
    tasks_unchanged: int = 0
    events: int = 0
    evidence_files: int = 0
    unassigned_tasks: int = 0
    clashes: tuple[ClashDto, ...] = ()
    skipped: int = 0
