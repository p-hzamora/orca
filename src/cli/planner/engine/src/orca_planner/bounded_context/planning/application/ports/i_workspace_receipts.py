from contextlib import AbstractAsyncContextManager
from typing import Literal, Protocol

from orca_planner.bounded_context.planning.application.dtos.workspace_receipt_dto import (
    WorkspaceReceiptDto,
)

type ReceiptKind = Literal["plan", "task"]


class IWorkspaceReceipts(Protocol):
    """Receipts are keyed by kind and by the ID of the plan or task."""

    def exclusive(
        self, subject: str, kind: ReceiptKind = "plan"
    ) -> AbstractAsyncContextManager[None]:
        """Hold the exclusive lock of one receipt for the duration of the block."""
        ...

    def find(self, subject: str, kind: ReceiptKind = "plan") -> WorkspaceReceiptDto | None:
        """The stored receipt, or None when there is none."""
        ...

    def plans(self) -> list[WorkspaceReceiptDto]:
        """Every stored plan receipt, in plan order.

        Raises:
            StoreError: If a receipt exists but cannot be read or is invalid.
        """
        ...

    def save(self, receipt: WorkspaceReceiptDto) -> WorkspaceReceiptDto:
        """Store the receipt atomically, never replacing one that exists.

        When a receipt already exists, the stored one is returned: the first writer wins.

        Raises:
            StoreError: If the receipt cannot be written.
        """
        ...

    def remove(self, subject: str, kind: ReceiptKind = "plan") -> bool:
        """Delete the receipt; the caller holds `exclusive`. Idempotent.

        Returns:
            True when a receipt existed and was removed, False when there was none.

        Raises:
            StoreError: If the receipt cannot be removed.
        """
        ...
