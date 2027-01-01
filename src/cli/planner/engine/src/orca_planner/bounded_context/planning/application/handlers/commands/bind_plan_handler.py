"""Record the Orca workspace that already coordinates a plan."""

from collections.abc import Callable
from contextlib import AsyncExitStack
from copy import deepcopy
from dataclasses import dataclass
from datetime import datetime
from pathlib import PurePosixPath, PureWindowsPath

from orca_planner.bounded_context.planning.application.dtos.workspace_receipt_dto import (
    Backend,
    WorkspaceReceiptDto,
)
from orca_planner.bounded_context.planning.application.handlers.commands.plan_members import (
    plan_members,
)
from orca_planner.bounded_context.planning.application.ports.i_workspace_receipts import (
    IWorkspaceReceipts,
)
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.entities.project_ref import (
    PathFlavour,
    ProjectRef,
)
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.repositories.i_planning_repository import (
    IPlanningRepository,
)
from orca_planner.bounded_context.planning.domain.services.plan_deletion import refuse_active_step
from orca_planner.bounded_context.planning.domain.services.transitions import transitions
from orca_planner.exceptions.planning_errors import (
    PlanBound,
    TaskProjectFixed,
    UnknownPlan,
    UnknownTask,
    WorkspaceBound,
)
from orca_planner.utils import FrozenObject

# `template` of a receipt that was bound, not started: no coordinator prompt was rendered.
BOUND_TEMPLATE = "bound"


class BindPlan(FrozenObject):
    plan_id: str
    workspace: str  # Orca worktree ID or absolute path, as given
    store: str  # absolute, resolved by the composition root
    project: str  # absolute
    backend: Backend
    # Move the plan here, and unbind the plan this workspace coordinated until now.
    replace: bool = False
    # Tasks of the plan that take `project`; read only with `replace`.
    move_tasks: tuple[str, ...] = ()


@dataclass
class BindPlanHandler:
    """Bind a plan to a workspace Orca already opened.

    The receipt is the one `orca start` saves, so a later start returns it and never opens a
    second workspace. Nothing here calls Orca.
    """

    uow: IPlanningUnitOfWork
    receipts: IWorkspaceReceipts
    clock: Callable[[], datetime]
    flavour: PathFlavour

    async def handle(self, command: BindPlan) -> WorkspaceReceiptDto:
        """Save the receipt of the plan's workspace, or return the one already saved.

        Raises:
            UnknownPlan: If the plan does not exist.
            PlanBound: If the plan is bound to a different workspace and `replace` is false.
            WorkspaceBound: If another plan is bound to the workspace and `replace` is false.
            PlanStepActive: If `replace` would take a workspace from a plan with a claimed step.
            UnknownTask: If `move_tasks` names a task that is not in the plan.
            TaskProjectFixed: If a task to move has started in another project.
        """
        try:
            async with self.uow.write() as repository:
                plan = await repository.find_plan(command.plan_id)
                if plan is not None and command.replace:
                    return await self._replace(repository, plan, command)
        except UnknownTask as error:  # no store yet: no plan either
            raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.") from error
        if plan is None:
            raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.")
        async with self.receipts.exclusive(plan.id):
            existing = self.receipts.find(plan.id)
            if existing is not None:
                if existing.worktree == command.workspace:
                    return existing
                raise PlanBound(
                    f"Plan {plan.id!r} is already bound to workspace "
                    f"{existing.worktree!r} ({existing.name}).",
                    {"plan": plan.id, "workspace": existing.worktree},
                )
            for other in self._others(command):
                raise WorkspaceBound(
                    f"Workspace {command.workspace!r} already coordinates plan "
                    f"{other!r}; a workspace coordinates one plan.",
                    {"workspace": command.workspace, "plan": other},
                )
            return self.receipts.save(self._receipt(command))

    async def _replace(
        self, repository: IPlanningRepository, plan: Plan, command: BindPlan
    ) -> WorkspaceReceiptDto:
        """Free the plan and the workspace of their current pair, then bind them.

        The store write stays open so no step can be claimed meanwhile, and the receipt locks
        are taken inside it, as `plan delete` does, in ID order so two swaps cannot deadlock.
        Every refusal comes before any effect.
        """
        async with AsyncExitStack() as locks:
            others = self._others(command)
            for plan_id in sorted({plan.id, *others}):
                await locks.enter_async_context(self.receipts.exclusive(plan_id))
            existing = self.receipts.find(plan.id)
            members = await plan_members(repository, plan)
            if existing is not None and existing.worktree == command.workspace:
                await self._move_tasks(repository, plan, members, command)
                return existing
            if existing is not None:
                refuse_active_step(plan, members)
            for other_id in others:
                other = await repository.find_plan(other_id)
                if other is not None:
                    refuse_active_step(other, await plan_members(repository, other))
            await self._move_tasks(repository, plan, members, command)
            for plan_id in (plan.id, *others):
                self.receipts.remove(plan_id)
            return self.receipts.save(self._receipt(command))

    async def _move_tasks(
        self,
        repository: IPlanningRepository,
        plan: Plan,
        members: dict[str, Task],
        command: BindPlan,
    ) -> None:
        """Point the named tasks at the project; one that cannot move refuses them all."""
        project = ProjectRef.from_text(command.project, self.flavour)
        moved: list[tuple[Task, Task]] = []
        for task_id in dict.fromkeys(command.move_tasks):
            task = members.get(task_id)
            if task is None:
                raise UnknownTask(f"Task {task_id!r} is not in plan {plan.id!r}.")
            if task.project == project:
                continue
            before = deepcopy(task)
            if not task.adopt_project(project):
                if (reason := task.started_reason()) is not None:
                    assert task.project is not None  # adopted above otherwise
                    raise TaskProjectFixed(task.id, reason, task.project.display)
                task.move_to_project(project)
            moved.append((before, task))
        for before, task in moved:
            await repository.save_task(task)
            await repository.log(task.id, transitions(before, task))

    def _others(self, command: BindPlan) -> list[str]:
        return [
            receipt.plan_id
            for receipt in self.receipts.plans()
            if receipt.worktree == command.workspace and receipt.plan_id != command.plan_id
        ]

    def _receipt(self, command: BindPlan) -> WorkspaceReceiptDto:
        location = command.workspace.partition("::")[2] or command.workspace
        if PureWindowsPath(location).drive:
            name = PureWindowsPath(location).name
        elif location.startswith("/"):
            name = PurePosixPath(location).name
        else:
            name = command.workspace
        return WorkspaceReceiptDto(
            plan_id=command.plan_id,
            name=name,
            worktree=command.workspace,
            store=command.store,
            project=command.project,
            backend=command.backend,
            launched=False,
            template=BOUND_TEMPLATE,
            created_at=self.clock().isoformat(timespec="seconds"),
        )
