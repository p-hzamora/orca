from typing import Protocol

from orca_planner.bounded_context.planning.application.dtos.orca_defaults_dto import (
    OrcaDefaultsDto,
)
from orca_planner.bounded_context.planning.domain.entities.project_ref import ProjectRef


class IOrcaDefaults(Protocol):
    def for_project(self, project: ProjectRef | None) -> OrcaDefaultsDto:
        """The `[orca]` defaults of a project; None is the invoking project.

        Raises:
            ProjectUnavailable: If the project folder does not exist.
        """
        ...
