from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.plan_dto import PlanDto
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.services.plan_edit import PlanEdit
from orca_planner.bounded_context.planning.domain.services.transitions import transitions
from orca_planner.exceptions.planning_errors import IncompletePlan, UnknownPlan, UnknownTask
from orca_planner.utils import FrozenObject


class EditPlan(FrozenObject):
    plan_id: str
    name: str | None = None  # None keeps it; "" clears it
    description: str | None = None
    hitl: bool | None = None
    parallel_tasks: bool | None = None
    coordinator_model: str | None = None  # None keeps it; "" clears it
    coordinator_effort: str | None = None
    worker_model: str | None = None
    worker_effort: str | None = None

    @property
    def changes_contract(self) -> bool:
        """Whether anything but the default agents changes; a sealed plan refuses that."""
        settings = (self.name, self.description, self.hitl, self.parallel_tasks)
        return any(value is not None for value in settings)


@dataclass
class EditPlanHandler:
    """Change the settings of an open plan; `hitl` is applied to every member task.

    This handler writes one Plan and N Tasks in one unit of work: a named exception to "one
    aggregate per transaction", like `DeletePlanHandler`, because each task keeps a copy of
    the plan's hitl and no event mechanism exists to drive a follow-up.

    SQLite commits all of it in one transaction. The file store stages the files and
    renames them, tasks first and the plan last, so a crash can leave the tasks new and the
    plan old. Repeating the same `--hitl` repairs that, because tasks are reconciled by
    their own hitl; until then `plan show` reports the old plan value.
    """

    uow: IPlanningUnitOfWork

    async def handle(self, command: EditPlan) -> PlanDto:
        """Apply the edit and report `saved`, or `unchanged` when nothing differs.

        Raises:
            UnknownPlan: If the plan does not exist.
            SealedPlanEdit: If the plan was compiled and more than its default agents change.
            IncompletePlan: If a member task is missing.
            PlanTaskStarted: If a task that must change has started.
            PlanDecisionsNeedPerson: If `--no-hitl` leaves a decision nobody can settle.
        """
        try:
            async with self.uow.write() as repository:
                plan = await repository.find_plan(command.plan_id)
                if plan is None:
                    raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.")
                if command.changes_contract:
                    plan.ensure_editable()
                members: dict[str, Task] = {}
                for task_id in plan.tasks:
                    task = await repository.find_task(task_id)
                    if task is None:
                        raise IncompletePlan(plan.id, task_id)
                    members[task_id] = task
                result = PlanEdit.apply(
                    plan,
                    members,
                    name=command.name,
                    description=command.description,
                    hitl=command.hitl,
                    parallel_tasks=command.parallel_tasks,
                    coordinator_model=command.coordinator_model,
                    coordinator_effort=command.coordinator_effort,
                    worker_model=command.worker_model,
                    worker_effort=command.worker_effort,
                )
                if not result.changed:
                    return PlanDto.from_plan(plan, members, "unchanged")
                changed = {task.id: task for task in result.tasks}
                for task in result.tasks:
                    await repository.save_task(task)
                    await repository.log(task.id, transitions(members[task.id], task))
                # The plan goes last: a repeat of the same edit finishes an interrupted one.
                await repository.save_plan(result.plan)
                return PlanDto.from_plan(result.plan, {**members, **changed}, "saved")
        except UnknownTask as error:  # no store yet: no plan either
            raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.") from error
