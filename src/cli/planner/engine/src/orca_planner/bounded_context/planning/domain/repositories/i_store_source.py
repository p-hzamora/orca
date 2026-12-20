from dataclasses import dataclass
from typing import Protocol

from orca_planner.bounded_context.planning.domain.entities.event import TaskEvent
from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.entities.project_ref import ProjectRef
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.services.store_import import StoreRecord


@dataclass(frozen=True, slots=True)
class SourceTask:
    task: Task
    record: StoreRecord
    events: tuple[TaskEvent, ...]
    evidence_folder: str | None  # absolute folder holding the task's evidence, if any


@dataclass(frozen=True, slots=True)
class SourcePlan:
    plan: Plan
    record: StoreRecord


class IStoreSource(Protocol):
    """A plan store read without writing: the import source, or a snapshot of the target."""

    @property
    def source_project(self) -> ProjectRef | None:
        """The project a per-project store belongs to; None for a bare store."""
        ...

    async def plans(self) -> tuple[SourcePlan, ...]: ...

    async def tasks(self) -> tuple[SourceTask, ...]: ...
