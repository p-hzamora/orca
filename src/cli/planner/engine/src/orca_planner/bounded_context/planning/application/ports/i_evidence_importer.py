from typing import Protocol

from orca_planner.utils import FrozenObject


class CopiedEvidenceDto(FrozenObject):
    folder: str
    files: int


class IEvidenceImporter(Protocol):
    def copy_in(self, task_id: str, source_folder: str) -> CopiedEvidenceDto:
        """Copy a task's evidence folder from another store into this one; idempotent.

        Raises:
            StoreError: If the copy fails or the source lies inside the target store.
        """
        ...
