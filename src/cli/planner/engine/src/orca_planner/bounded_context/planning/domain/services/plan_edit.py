"""The rules of `plan edit`: what an open plan's settings may change to, and what that touches."""

from collections.abc import Mapping
from copy import deepcopy
from dataclasses import dataclass

from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.exceptions.planning_errors import PlanDecisionsNeedPerson, PlanTaskStarted


@dataclass(frozen=True, slots=True)
class PlanEditResult:
    """The edited plan and the member tasks whose hitl changed; inputs are never mutated."""

    plan: Plan
    plan_changed: bool
    tasks: tuple[Task, ...]  # copies, plan order

    @property
    def changed(self) -> bool:
        return self.plan_changed or bool(self.tasks)


class PlanEdit:
    """Stateless rules over a plan and its member tasks; it changes nothing it is given."""

    @staticmethod
    def apply(
        plan: Plan,
        tasks: Mapping[str, Task],
        *,
        name: str | None,
        description: str | None,
        hitl: bool | None,
        parallel_tasks: bool | None = None,
        coordinator_model: str | None = None,
        coordinator_effort: str | None = None,
        worker_model: str | None = None,
        worker_effort: str | None = None,
    ) -> PlanEditResult:
        """Apply the edit to copies, or raise the first refusal that applies.

        Tasks are reconciled by their own hitl, so repeating `--hitl` heals a plan whose
        tasks and record disagree after an interrupted write.

        Args:
            plan: The plan to edit.
            tasks: Every member task by ID.
            name: The new name; None keeps it, "" clears it.
            description: The new description; None keeps it, "" clears it.
            hitl: The new setting for the plan and every task; None keeps it.
            parallel_tasks: The new setting for the plan; None keeps it. Tasks hold no copy, so
                it may change while they run.
            coordinator_model: The default coordinator's model; None keeps it, "" clears it.
            coordinator_effort: The default coordinator's effort; None keeps it, "" clears it.
            worker_model: The default step worker's model; None keeps it, "" clears it.
            worker_effort: The default step worker's effort; None keeps it, "" clears it.
                Default agents also change on a sealed plan, and while it runs.

        Raises:
            SealedPlanEdit: If the plan is not open and more than its default agents change.
            UnknownWorkerModel: If a model has no known agent prefix.
            PlanTaskStarted: If a task that must change has a claim, evidence or decision.
            PlanDecisionsNeedPerson: If `hitl` is False and a decision has no rule or agent.
        """
        staffed = plan.with_agents(
            coordinator_model=coordinator_model,
            coordinator_effort=coordinator_effort,
            worker_model=worker_model,
            worker_effort=worker_effort,
        )
        if name is None and description is None and hitl is None and parallel_tasks is None:
            return PlanEditResult(plan=staffed, plan_changed=not staffed.same_as(plan), tasks=())
        plan.ensure_editable()
        retarget = (
            []
            if hitl is None
            else [tasks[t] for t in plan.tasks if t in tasks and tasks[t].hitl != hitl]
        )
        for task in retarget:
            if (reason := task.started_reason()) is not None:
                raise PlanTaskStarted(plan.id, task.id, reason)
        if hitl is False:
            waiting = [f"{task.id}:{key}" for task in retarget for key in task.open_decisions()]
            if waiting:
                raise PlanDecisionsNeedPerson(plan.id, waiting)
        edited = staffed.edited(
            name=name, description=description, hitl=hitl, parallel_tasks=parallel_tasks
        )
        changed: list[Task] = []
        for task in retarget:
            copy = deepcopy(task)
            copy.set_hitl(bool(hitl))
            changed.append(copy)
        return PlanEditResult(
            plan=edited, plan_changed=not edited.same_as(plan), tasks=tuple(changed)
        )
