from collections.abc import Callable
from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.store_import_dto import (
    ClashDto,
    StoreImportDto,
)
from orca_planner.bounded_context.planning.application.projections.store_import_analysis import (
    analyse_store_import,
    summarise,
)
from orca_planner.bounded_context.planning.domain.repositories.i_store_source import IStoreSource
from orca_planner.utils import FrozenObject


class PreviewStoreImport(FrozenObject):
    pass


@dataclass
class PreviewStoreImportHandler:
    """Report what an import would write and what would clash; changes nothing."""

    source: IStoreSource
    target: IStoreSource
    project_key: Callable[[str], str]

    async def handle(self, query: PreviewStoreImport) -> StoreImportDto:
        analysis = await analyse_store_import(self.source, self.target, self.project_key)
        counts = summarise(analysis, self.source)
        origin = self.source.source_project
        clashes = tuple(ClashDto.from_verdict(v) for v in analysis.verdicts if v.outcome == "clash")
        return StoreImportDto(
            outcome="planned",
            source_project=origin.display if origin else None,
            evidence_files=0,
            clashes=clashes,
            skipped=len(clashes),
            **counts,
        )
