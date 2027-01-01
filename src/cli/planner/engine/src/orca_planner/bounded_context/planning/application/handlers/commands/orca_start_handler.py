"""Open one Orca coordinator workspace for a plan or for one of its tasks, idempotently."""

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime

from orca_planner.bounded_context.planning.application.dtos.orca_defaults_dto import (
    OrcaDefaultsDto,
)
from orca_planner.bounded_context.planning.application.dtos.step_dto import to_worker_dto
from orca_planner.bounded_context.planning.application.dtos.workspace_receipt_dto import (
    Backend,
    WorkspaceReceiptDto,
)
from orca_planner.bounded_context.planning.application.ports.i_orca_defaults import IOrcaDefaults
from orca_planner.bounded_context.planning.application.ports.i_orca_workers import (
    IOrcaWorkers,
    WorkspaceRequest,
)
from orca_planner.bounded_context.planning.application.ports.i_workspace_receipts import (
    IWorkspaceReceipts,
)
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.services.coordinator_prompt import (
    TEMPLATE_VERSION,
    Predecessor,
    render_coordinator_prompt,
    render_task_prompt,
)
from orca_planner.bounded_context.planning.domain.services.plan_readiness import (
    unfinished_predecessors,
)
from orca_planner.exceptions.planning_errors import (
    MissingCoordinatorModel,
    MissingCoordinatorRepo,
    UnknownPlan,
    UnknownTask,
    WorkflowGate,
)
from orca_planner.utils import FrozenObject


class StartWorkspace(FrozenObject):
    plan_id: str
    store: str  # absolute, resolved by the composition root
    project: str  # absolute
    backend: Backend


class StartTaskWorkspace(FrozenObject):
    task_id: str
    store: str
    project: str
    backend: Backend
    report_to: str | None = None  # the terminal of the plan coordinator that asked


@dataclass
class OrcaStartHandler:
    """Start the coordinator workspace of a plan at most once.

    Order: exists, lock, find, resolve, open, save. A stored receipt is returned unchanged
    without calling Orca or reading the config, and a receipt is saved only after Orca
    opened the workspace, so a failed start leaves nothing behind.
    """

    uow: IPlanningUnitOfWork
    workers: IOrcaWorkers
    receipts: IWorkspaceReceipts
    clock: Callable[[], datetime]
    defaults: OrcaDefaultsDto = OrcaDefaultsDto()
    project_defaults: IOrcaDefaults | None = None

    async def handle_task(self, command: StartTaskWorkspace) -> WorkspaceReceiptDto:
        """Return the receipt of the task's workspace, opening it when there is none.

        It nests under the plan's workspace when the plan has one, else it is a root. The
        workspace starts from the branch of the first task it depends on; the prompt has
        the coordinator merge the others before it dispatches.

        Raises:
            UnknownTask: If the task does not exist.
            WorkflowGate: If the task has no plan, or a task it depends on is unfinished.
            PlanStopped: If the plan is stopped.
            MissingCoordinatorModel: If no coordinator model is configured.
            MissingCoordinatorRepo: If no Orca repo is configured.
            OrcaUnavailable: If Orca cannot open the workspace; nothing is saved.
        """
        async with self.receipts.exclusive(command.task_id, "task"):
            existing = self.receipts.find(command.task_id, "task")
            if existing is not None:
                return existing
            return await self._open_task(command)

    async def _open_task(self, command: StartTaskWorkspace) -> WorkspaceReceiptDto:
        async with self.uow.write() as repository:
            task = await repository.find_task(command.task_id)
            if task is None:
                raise UnknownTask(f"Task {command.task_id!r} does not exist.")
            plan_id = await repository.plan_of(command.task_id)
            plan = None if plan_id is None else await repository.find_plan(plan_id)
            if plan is None:
                raise WorkflowGate(f"Task {command.task_id!r} belongs to no plan.")
            plan.ensure_running()
            tasks = {command.task_id: task}
            for link in plan.links_into(command.task_id):
                producer = await repository.find_task(link.from_task)
                if producer is None:
                    raise UnknownTask(f"Task {link.from_task!r} does not exist.")
                tasks[link.from_task] = producer
        if waiting := unfinished_predecessors(plan, tasks, command.task_id):
            raise WorkflowGate(
                f"Task {command.task_id!r} depends on unfinished tasks {list(waiting)}.",
                {"waiting_for": list(waiting), "plan": plan.id},
            )
        coordinator = self.defaults.coordinator_for(to_worker_dto(plan.coordinator))
        if coordinator.model is None or coordinator.agent is None:
            raise MissingCoordinatorModel(plan.id)
        defaults = self.defaults
        if self.project_defaults is not None:
            defaults = self.project_defaults.for_project(task.project)
        if defaults.repo is None:
            raise MissingCoordinatorRepo(plan.id)
        predecessors: list[Predecessor] = []
        base = defaults.base
        based = False
        for link in plan.links_into(command.task_id):
            receipt = self.receipts.find(link.from_task, "task")
            branch = None
            if receipt is not None and receipt.repo == defaults.repo:
                branch = receipt.branch
            if branch is not None and not based:
                base, based = branch, True
            predecessors.append(Predecessor(link.from_task, branch))
        prompt = render_task_prompt(
            plan.id,
            command.task_id,
            command.store,
            command.project,
            command.backend,
            predecessors=tuple(predecessors),
            report_to=command.report_to,
        )
        name = f"task-{command.task_id}"
        plan_receipt = self.receipts.find(plan.id)
        opened = await self.workers.open_workspace(
            WorkspaceRequest(
                name=name,
                repo=defaults.repo,
                base=base,
                agent=coordinator.agent,
                effort=coordinator.effort,
                model=coordinator.model,
                prompt=prompt,
                parent=None if plan_receipt is None else plan_receipt.worktree,
            )
        )
        return self.receipts.save(
            WorkspaceReceiptDto(
                plan_id=plan.id,
                task_id=command.task_id,
                branch=opened.branch,
                name=name,
                worktree=opened.worktree,
                terminal=opened.terminal,
                store=command.store,
                project=command.project,
                backend=command.backend,
                agent=coordinator.agent,
                effort=coordinator.effort,
                model=coordinator.model,
                repo=defaults.repo,
                launched=not opened.reused,
                template=TEMPLATE_VERSION,
                created_at=self.clock().isoformat(timespec="seconds"),
            )
        )

    async def handle(self, command: StartWorkspace) -> WorkspaceReceiptDto:
        """Return the receipt of the plan's workspace, opening it when there is none.

        Raises:
            UnknownPlan: If the plan does not exist.
            PlanStopped: If the plan is stopped.
            MissingCoordinatorModel: If no coordinator model is configured.
            MissingCoordinatorRepo: If no Orca repo is configured.
            UnknownWorkerModel: If the configured model has no known agent prefix.
            OrcaUnavailable: If Orca cannot open the workspace; nothing is saved.
        """
        plan = await self._require_plan(command.plan_id)
        async with self.receipts.exclusive(command.plan_id):
            existing = self.receipts.find(command.plan_id)
            if existing is not None:
                return existing
            return await self._open(command, plan)

    async def _require_plan(self, plan_id: str) -> Plan:
        """Read the plan, then release the store."""
        try:
            async with self.uow.write() as repository:
                found = await repository.find_plan(plan_id)
        except UnknownTask as error:  # no store yet: no plan either
            raise UnknownPlan(f"Plan {plan_id!r} does not exist.") from error
        if found is None:
            raise UnknownPlan(f"Plan {plan_id!r} does not exist.")
        return found

    async def _open(self, command: StartWorkspace, plan: Plan) -> WorkspaceReceiptDto:
        """Resolve the coordinator, open the workspace, then save the receipt."""
        plan.ensure_running()
        coordinator = self.defaults.coordinator_for(to_worker_dto(plan.coordinator))
        if coordinator.model is None or coordinator.agent is None:
            raise MissingCoordinatorModel(command.plan_id)
        repo = self.defaults.repo
        if repo is None:
            raise MissingCoordinatorRepo(command.plan_id)
        name = f"plan-{command.plan_id}"
        prompt = render_coordinator_prompt(
            command.plan_id, command.store, command.project, command.backend
        )
        opened = await self.workers.open_workspace(
            WorkspaceRequest(
                name=name,
                repo=repo,
                base=self.defaults.base,
                agent=coordinator.agent,
                effort=coordinator.effort,
                model=coordinator.model,
                prompt=prompt,
            )
        )
        return self.receipts.save(
            WorkspaceReceiptDto(
                plan_id=command.plan_id,
                name=name,
                branch=opened.branch,
                worktree=opened.worktree,
                terminal=opened.terminal,
                store=command.store,
                project=command.project,
                backend=command.backend,
                agent=coordinator.agent,
                effort=coordinator.effort,
                model=coordinator.model,
                repo=repo,
                launched=not opened.reused,
                template=TEMPLATE_VERSION,
                created_at=self.clock().isoformat(timespec="seconds"),
            )
        )
