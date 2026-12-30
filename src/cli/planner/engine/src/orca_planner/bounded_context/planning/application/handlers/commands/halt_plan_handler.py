"""Stop a plan, or let it continue."""

from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.plan_dto import PlanDto
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.exceptions.planning_errors import IncompletePlan, UnknownPlan, UnknownTask
from orca_planner.utils import FrozenObject


class HaltPlan(FrozenObject):
    plan_id: str
    stopped: bool  # False resumes it


@dataclass
class HaltPlanHandler:
    """Record whether steps of a plan may start. Claims already made are left as they are."""

    uow: IPlanningUnitOfWork

    async def handle(self, command: HaltPlan) -> PlanDto:
        """Stop or resume the plan; `unchanged` when it already is in that state.

        Raises:
            UnknownPlan: If the plan does not exist.
            IncompletePlan: If a member task is missing.
        """
        try:
            async with self.uow.write() as repository:
                plan = await repository.find_plan(command.plan_id)
                if plan is None:
                    raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.")
                members: dict[str, Task] = {}
                for task_id in plan.tasks:
                    task = await repository.find_task(task_id)
                    if task is None:
                        raise IncompletePlan(plan.id, task_id)
                    members[task_id] = task
                if plan.stopped == command.stopped:
                    return PlanDto.from_plan(plan, members, "unchanged")
                changed = plan.with_stopped(command.stopped)
                await repository.save_plan(changed)
                return PlanDto.from_plan(changed, members, "saved")
        except UnknownTask as error:  # no store yet: no plan either
            raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.") from error
