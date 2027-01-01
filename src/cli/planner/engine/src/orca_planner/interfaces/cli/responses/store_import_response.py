from typing import Literal, Self

from orca_planner.bounded_context.planning.application.dtos.store_import_dto import StoreImportDto
from orca_planner.interfaces.cli.responses import Response


class ClashResponse(Response):
    kind: Literal["plan", "task"]
    id: str
    reason: Literal["different_content", "different_plan", "member_clash", "plan_clash"]
    source_project: str | None
    existing_project: str | None


class StoreImportResponse(Response):
    outcome: Literal["imported"]
    source: str
    source_project: str | None
    plans_new: int
    plans_unchanged: int
    tasks_new: int
    tasks_unchanged: int
    events: int
    evidence_files: int
    unassigned_tasks: int
    clashes: tuple[ClashResponse, ...]
    skipped: int

    @classmethod
    def from_dto(cls, dto: StoreImportDto, *, source: str) -> Self:
        return cls(
            outcome="imported",
            source=source,
            source_project=dto.source_project,
            plans_new=dto.plans_new,
            plans_unchanged=dto.plans_unchanged,
            tasks_new=dto.tasks_new,
            tasks_unchanged=dto.tasks_unchanged,
            events=dto.events,
            evidence_files=dto.evidence_files,
            unassigned_tasks=dto.unassigned_tasks,
            clashes=tuple(ClashResponse.model_validate(c) for c in dto.clashes),
            skipped=dto.skipped,
        )
