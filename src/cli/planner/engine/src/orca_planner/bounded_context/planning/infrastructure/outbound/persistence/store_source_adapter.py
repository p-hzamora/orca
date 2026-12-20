"""Reads a plan store, whatever its backend, as canonical records for import and comparison."""

import hashlib
from copy import deepcopy
from pathlib import Path
from typing import Literal

from pydantic import TypeAdapter

from orca_planner.bounded_context.planning.domain.entities.event import TaskEvent
from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.entities.project_ref import ProjectRef
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.repositories.i_store_source import (
    SourcePlan,
    SourceTask,
)
from orca_planner.bounded_context.planning.domain.services.store_import import (
    EvidenceHash,
    StoreRecord,
)
from orca_planner.bounded_context.planning.infrastructure.outbound.persistence.evidence_archive import (
    EvidenceArchive,
)
from orca_planner.bounded_context.planning.infrastructure.outbound.persistence.file_adapter import (
    FilePlanningAdapter,
)
from orca_planner.bounded_context.planning.infrastructure.outbound.persistence.sqlite_adapter import (
    SQLitePlanningAdapter,
)

_TASK = TypeAdapter(Task)
_PLAN = TypeAdapter(Plan)
EVIDENCE_TOKEN = "@evidence"

type Backend = Literal["file", "sqlite"]


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        while chunk := file.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def _hashes(folder: Path) -> tuple[EvidenceHash, ...]:
    if not folder.is_dir():
        return ()
    return tuple(
        EvidenceHash(path=path.relative_to(folder).as_posix(), sha256=_sha256(path))
        for path in sorted(folder.rglob("*"))
        if path.is_file()
    )


class StoreSourceAdapter:
    """Implements `IStoreSource` over a store opened read-only; a missing store is empty."""

    def __init__(
        self, backend: Backend, store: Path, source_project: ProjectRef | None = None
    ) -> None:
        self.backend = backend
        self.store = store
        self._project = source_project
        self.root = store.parent if backend == "sqlite" else store
        self.archive = EvidenceArchive(self.root)
        self.persistence: FilePlanningAdapter | SQLitePlanningAdapter = (
            SQLitePlanningAdapter(store, read_only=True)
            if backend == "sqlite"
            else FilePlanningAdapter(store, read_only=True)
        )

    @property
    def source_project(self) -> ProjectRef | None:
        return self._project

    def _exists(self) -> bool:
        return self.store.exists()

    async def plans(self) -> tuple[SourcePlan, ...]:
        if not self._exists():
            return ()
        ids = [p.plan_id for p in await self.persistence.plan_summaries()]
        found: list[SourcePlan] = []
        async with self.persistence.reading() as repository:
            for plan_id in ids:
                plan = await repository.find_plan(plan_id)
                if plan is None:
                    continue
                document = _PLAN.dump_python(plan, mode="json")
                record = StoreRecord(
                    kind="plan", id=plan.id, document=document, members=tuple(plan.tasks)
                )
                found.append(SourcePlan(plan=plan, record=record))
        return tuple(found)

    async def tasks(self) -> tuple[SourceTask, ...]:
        if not self._exists():
            return ()
        summaries = await self.persistence.summaries()
        found: list[SourceTask] = []
        for summary in summaries:
            async with self.persistence.reading() as repository:
                task = await repository.find_task(summary.id)
            if task is None:
                continue
            events = tuple(e.to_task_event() for e in await self.persistence.events(summary.id))
            found.append(self._source_task(task, summary.plan_id, events))
        return tuple(found)

    def _source_task(
        self, task: Task, plan_id: str | None, events: tuple[TaskEvent, ...]
    ) -> SourceTask:
        folder = self.archive.evidence_folder(task.id)
        canonical = deepcopy(task)
        canonical.relocate_evidence(str(folder), EVIDENCE_TOKEN)
        record = StoreRecord(
            kind="task",
            id=task.id,
            document=_TASK.dump_python(canonical, mode="json"),
            evidence=_hashes(folder),
            plan_id=plan_id,
        )
        return SourceTask(
            task=task,
            record=record,
            events=events,
            evidence_folder=str(folder) if folder.is_dir() else None,
        )
