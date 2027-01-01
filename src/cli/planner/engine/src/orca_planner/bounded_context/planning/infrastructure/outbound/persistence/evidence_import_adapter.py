"""Copies a task's evidence folder from another plan store into this one."""

import re
import shutil
from pathlib import Path

from orca_planner.bounded_context.planning.application.ports.i_evidence_importer import (
    CopiedEvidenceDto,
)
from orca_planner.exceptions.planning_errors import StoreError

_UNSAFE = re.compile(r"[^A-Za-z0-9._-]")


class EvidenceImportAdapter:
    """Implements `IEvidenceImporter` under `<root>/tasks/<task>/evidence`; repeating is harmless."""

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()

    def copy_in(self, task_id: str, source_folder: str) -> CopiedEvidenceDto:
        source = Path(source_folder)
        segment = _UNSAFE.sub("_", task_id).lstrip(".") or "_"
        target = self.root / "tasks" / segment / "evidence"
        if not source.is_dir():
            return CopiedEvidenceDto(folder=str(target), files=0)
        resolved = source.resolve()
        if resolved.is_relative_to(self.root):
            raise StoreError(f"The evidence folder {resolved} is inside the target store.")
        try:
            shutil.copytree(resolved, target, dirs_exist_ok=True)
        except OSError as error:
            raise StoreError(f"Cannot copy the evidence from {resolved}: {error}") from error
        files = sum(1 for path in target.rglob("*") if path.is_file())
        return CopiedEvidenceDto(folder=str(target), files=files)
