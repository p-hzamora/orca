from collections.abc import Callable
from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.store_import_dto import (
    ClashDto,
    StoreImportDto,
)
from orca_planner.bounded_context.planning.application.ports.i_evidence_importer import (
    IEvidenceImporter,
)
from orca_planner.bounded_context.planning.application.ports.i_store_source import IStoreSource
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.application.projections.store_import_analysis import (
    analyse_store_import,
    summarise,
)
from orca_planner.exceptions.planning_errors import StoreClash
from orca_planner.utils import FrozenObject


class ImportStore(FrozenObject):
    skip_clashes: bool = False


@dataclass
class ImportStoreHandler:
    """Copy plans, tasks, events and evidence from another store; the source is never touched.

    One unit of work covers the whole import so it is all or nothing (a documented exception
    to one aggregate per transaction, as for `CreatePlanWithTask`).
    """

    uow: IPlanningUnitOfWork
    source: IStoreSource
    target: IStoreSource
    evidence: IEvidenceImporter
    project_key: Callable[[str], str]

    async def handle(self, command: ImportStore) -> StoreImportDto:
        """Import every new record; identical ones are left alone.

        Raises:
            StoreClash: If a record clashes and `skip_clashes` is off, or a new ID appeared in
                the target before the write; nothing is written.
        """
        analysis = await analyse_store_import(self.source, self.target, self.project_key)
        clashes = tuple(ClashDto.from_verdict(v) for v in analysis.verdicts if v.outcome == "clash")
        if clashes and not command.skip_clashes:
            raise StoreClash([c.model_dump() for c in clashes])
        fresh = {(v.kind, v.id) for v in analysis.verdicts if v.outcome == "new"}
        origin = self.source.source_project
        files = 0
        async with self.uow.write(create=True) as repository:
            late: list[dict[str, object]] = []
            for kind, record_id in sorted(fresh):
                found = (
                    await repository.find_plan(record_id)
                    if kind == "plan"
                    else await repository.find_task(record_id)
                )
                if found is not None:  # added to the target after the analysis
                    late.append(
                        ClashDto(
                            kind=kind,
                            id=record_id,
                            reason="different_content",
                            source_project=origin.display if origin else None,
                            existing_project=None,
                        ).model_dump()
                    )
            if late:
                raise StoreClash(late)
            for item in analysis.tasks:
                task = item.task
                if ("task", task.id) not in fresh:
                    continue
                if item.evidence_folder is not None:
                    copied = self.evidence.copy_in(task.id, item.evidence_folder)
                    files += copied.files
                    task.relocate_evidence(item.evidence_folder, copied.folder)
                if origin is not None:
                    task.adopt_project(origin)
                await repository.save_task(task)
                await repository.log(task.id, list(item.events))
            for plan_item in analysis.plans:
                if ("plan", plan_item.plan.id) in fresh:
                    await repository.save_plan(plan_item.plan)
        counts = summarise(analysis, self.source)
        return StoreImportDto(
            outcome="imported",
            source_project=origin.display if origin else None,
            evidence_files=files,
            clashes=clashes,
            skipped=len(clashes),
            **counts,
        )
