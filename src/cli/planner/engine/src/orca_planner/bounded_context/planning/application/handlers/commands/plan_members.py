"""The member tasks of a plan, read in the caller's unit of work."""

from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.repositories.i_planning_repository import (
    IPlanningRepository,
)


async def plan_members(repository: IPlanningRepository, plan: Plan) -> dict[str, Task]:
    """The member tasks that exist; one missing after an interrupted delete is skipped."""
    tasks: dict[str, Task] = {}
    for task_id in plan.tasks:
        task = await repository.find_task(task_id)
        if task is not None:
            tasks[task_id] = task
    return tasks
