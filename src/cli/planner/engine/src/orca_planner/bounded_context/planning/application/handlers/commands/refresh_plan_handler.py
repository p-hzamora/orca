from copy import deepcopy
from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.refreshed_plan_dto import (
    RefreshedPlanDto,
    RefreshedTaskDto,
)
from orca_planner.bounded_context.planning.application.handlers.commands.member_task import (
    build_member,
)
from orca_planner.bounded_context.planning.application.ports.i_workflows import IWorkflowCatalog
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.services.plan_readiness import (
    check_link_outputs,
)
from orca_planner.bounded_context.planning.domain.services.transitions import transitions
from orca_planner.exceptions.planning_errors import (
    IncompletePlan,
    InvalidPlan,
    UnknownPlan,
    UnknownTask,
    WorkflowGate,
)
from orca_planner.utils import FrozenObject


class RefreshPlan(FrozenObject):
    plan_id: str
    preview: bool = False


@dataclass
class RefreshPlanHandler:
    """Bring the saved edits of workflows and steps into a plan that already exists.

    Work that ran is never touched. A task nothing started on is rebuilt from the latest
    version of its workflow. A started one stays on its version and takes the new text of the
    steps that have not run, as long as the graph and the artifacts are the same.

    One Plan's tasks are saved in one unit of work, like `EditPlanHandler`: links between
    tasks are checked against all of them together.
    """

    uow: IPlanningUnitOfWork
    catalog: IWorkflowCatalog

    async def handle(self, command: RefreshPlan) -> RefreshedPlanDto:
        """Refresh every task, or with `preview` only report what would change.

        Raises:
            UnknownPlan: If the plan does not exist.
            IncompletePlan: If a member task is missing.
            InvalidPlan: If a link needs an output a workflow no longer gives; nothing changes.
        """
        try:
            async with self.uow.write() as repository:
                plan = await repository.find_plan(command.plan_id)
                if plan is None:
                    raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.")
                before: dict[str, Task] = {}
                for task_id in plan.tasks:
                    task = await repository.find_task(task_id)
                    if task is None:
                        raise IncompletePlan(plan.id, task_id)
                    before[task_id] = task
                after = deepcopy(before)
                results = tuple(self._refresh(plan, task) for task in after.values())
                updated = [r.id for r in results if r.outcome == "updated"]
                if updated and (issues := check_link_outputs(plan, after)):
                    raise InvalidPlan.of([issue.as_error() for issue in issues])
                if command.preview:
                    return RefreshedPlanDto(id=plan.id, outcome="preview", tasks=results)
                if not updated:
                    return RefreshedPlanDto(id=plan.id, outcome="unchanged", tasks=results)
                released: list[tuple[str, Task]] = []
                for task_id in updated:
                    old, new = _refs(before[task_id]), _refs(after[task_id])
                    for ref in new - old:
                        # Pin before saving: a stale pin only blocks a delete.
                        self.catalog.pin(ref, task_id)
                    await repository.save_task(after[task_id])
                    await repository.log(task_id, transitions(before[task_id], after[task_id]))
                    released += [(ref, before[task_id]) for ref in old - new]
                for ref, task in released:
                    self.catalog.release(ref, task.id, task.project)
                return RefreshedPlanDto(id=plan.id, outcome="updated", tasks=results)
        except UnknownTask as error:  # no store yet: no plan either
            raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.") from error

    def _refresh(self, plan: Plan, task: Task) -> RefreshedTaskDto:
        """Refresh the task in place and say what changed."""
        if task.workflow is None or task.finished:
            pinned = task.workflow.ref if task.workflow else None
            return RefreshedTaskDto(id=task.id, outcome="unchanged", workflow=pinned)
        started = task.started_reason() is not None
        # A compiled plan names its versions in its file, so it stays on them too.
        latest = plan.open and not started
        ref = task.workflow.ref.partition("@")[0] if latest else task.workflow.ref
        built = build_member(
            self.catalog,
            task.id,
            task.request,
            ref,
            task.workflow.params,
            hitl=task.hitl,
            imports=plan.imports_of(task.id),
            layers_of=task.project,
        )
        if built.task is None:
            reason = "; ".join(issue.message for issue in (*built.issues, *built.unsupplied))
            return RefreshedTaskDto(
                id=task.id, outcome="skipped", workflow=task.workflow.ref, reason=reason
            )
        if started:
            try:
                changed, kept = task.refresh(built.task)
            except WorkflowGate as error:
                return RefreshedTaskDto(
                    id=task.id, outcome="skipped", workflow=task.workflow.ref, reason=error.message
                )
            return RefreshedTaskDto(
                id=task.id,
                outcome="updated" if changed else "unchanged",
                workflow=task.workflow.ref,
                changed=changed,
                kept=kept,
            )
        old = {**{k: s.spec for k, s in task.steps.items()}, **task.gates}
        new = {**{k: s.spec for k, s in built.task.steps.items()}, **built.task.gates}
        changed = tuple(k for k in dict.fromkeys((*old, *new)) if old.get(k) != new.get(k))
        rebuilt = task.rebuild(built.task)
        return RefreshedTaskDto(
            id=task.id,
            outcome="updated" if rebuilt else "unchanged",
            workflow=task.workflow.ref,
            changed=changed,
        )


def _refs(task: Task) -> set[str]:
    return set(task.workflow.refs()) if task.workflow else set()
