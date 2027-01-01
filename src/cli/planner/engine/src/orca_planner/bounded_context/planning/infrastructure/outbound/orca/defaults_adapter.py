"""`[orca]` defaults of the project a task belongs to, loaded lazily and cached per project."""

from collections.abc import Callable
from pathlib import Path

from orca_planner.bounded_context.planning.application.dtos.orca_defaults_dto import (
    OrcaDefaultsDto,
)
from orca_planner.bounded_context.planning.domain.entities.project_ref import ProjectRef
from orca_planner.exceptions.planning_errors import ProjectUnavailable


class OrcaDefaultsAdapter:
    """Implements `IOrcaDefaults`; `load` reads one project's config (None: the process cwd)."""

    def __init__(
        self, invoking: Path | None, load: Callable[[Path | None], OrcaDefaultsDto]
    ) -> None:
        self.invoking = invoking
        self.load = load
        self.cache: dict[str, OrcaDefaultsDto] = {}

    def for_project(self, project: ProjectRef | None) -> OrcaDefaultsDto:
        if project is None:
            return self._cached("", self.invoking)
        folder = Path(project.display)
        if self.invoking is not None and _same(folder, self.invoking):
            return self._cached("", self.invoking)
        if not folder.is_dir():
            raise ProjectUnavailable(project.display)
        return self._cached(project.key, folder)

    def _cached(self, key: str, folder: Path | None) -> OrcaDefaultsDto:
        if key not in self.cache:
            self.cache[key] = self.load(folder)
        return self.cache[key]


def _same(left: Path, right: Path) -> bool:
    return left.absolute() == right.absolute()
