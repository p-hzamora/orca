from typing import Protocol

from orca_planner.bounded_context.planning.application.dtos.brief_dto import BriefDto
from orca_planner.bounded_context.planning.application.dtos.step_dto import DispatchDto
from orca_planner.bounded_context.planning.domain.entities.project_ref import ProjectRef
from orca_planner.utils import FrozenObject


class WorkerReceipt(FrozenObject):
    remote_task: str
    dispatch_id: str
    workspace: str


class WorkspaceRequest(FrozenObject):
    name: str
    repo: str
    base: str | None
    agent: str
    effort: str | None
    model: str
    prompt: str
    parent: str | None = None  # Orca worktree ID to nest under; None opens a root


class OpenedWorkspace(FrozenObject):
    worktree: str
    terminal: str | None = None
    reused: bool = False
    branch: str | None = None


class IOrcaWorkers(Protocol):
    async def start(
        self,
        dispatch: DispatchDto,
        brief: BriefDto,
        project: ProjectRef | None = None,
        rules: str = "",
    ) -> WorkerReceipt:
        """Start the worker. One that opens a worktree starts from the project folder; a
        current one from the process cwd, which Orca reads as the caller's workspace."""
        ...

    async def caller_shares_repository(self, project: ProjectRef) -> bool:
        """Whether a current worker would work in a checkout of the project's repository."""
        ...

    async def locate(self, dispatch: DispatchDto) -> WorkerReceipt: ...

    async def open_workspace(self, request: WorkspaceRequest) -> OpenedWorkspace:
        """Open the named workspace, idempotent by name.

        Returns the existing worktree (reused=True) or creates it and launches the agent. The
        agent is launched only in the call that creates the worktree, never on one that already
        exists.

        Raises:
            OrcaUnavailable: On any Orca failure.
        """
        ...
