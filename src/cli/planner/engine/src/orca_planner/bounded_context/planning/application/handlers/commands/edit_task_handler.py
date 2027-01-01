from copy import deepcopy
from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.edited_task_dto import EditedTaskDto
from orca_planner.bounded_context.planning.application.handlers.commands.member_task import (
    build_member,
    task_inputs,
)
from orca_planner.bounded_context.planning.application.ports.i_workflows import IWorkflowCatalog
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.entities.plan import PlanIssue
from orca_planner.bounded_context.planning.domain.entities.project_ref import (
    PathFlavour,
    ProjectRef,
)
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.entities.ticket_ref import TicketRef
from orca_planner.bounded_context.planning.domain.services.plan_readiness import (
    check_link_outputs,
)
from orca_planner.bounded_context.planning.domain.services.transitions import transitions
from orca_planner.exceptions.planning_errors import (
    InvalidPlan,
    PlanSealed,
    UnknownPlan,
    UnknownTask,
)
from orca_planner.utils import FrozenObject


class EditTask(FrozenObject):
    id: str
    request: str | None = None  # the new request text, already read from its file
    workflow: str | None = None  # NAME or NAME@VERSION
    params: dict[str, str] = {}
    project: str | None = None  # an absolute project directory
    ticket: dict[str, str] | None = None  # the fields of `TicketRef`; None keeps the current one
    no_ticket: bool = False  # drop the current ticket
    takes: tuple[tuple[str, str], ...] | None = None  # (producer, output); None keeps the links


def _invalid(issues: list[PlanIssue]) -> InvalidPlan:
    return InvalidPlan.of([issue.as_error() for issue in issues])


def _refs(task: Task) -> tuple[str, ...]:
    return task.workflow.refs() if task.workflow else ()


@dataclass
class EditTaskHandler:
    """Change the request, workflow, ticket or incoming links of a task nothing has started on.

    The task is rebuilt with the checks `task create` makes. External effects follow the
    `DeleteTaskHandler` rule: new versions are pinned before the record is saved and the
    old ones are released last, inside the write, so a failing release rolls the record
    back. A crash or commit failure after the release leaves the old version unpinned while
    the record is unchanged; repeating the same edit finishes the job.
    """

    uow: IPlanningUnitOfWork
    catalog: IWorkflowCatalog
    flavour: PathFlavour

    async def handle(self, command: EditTask) -> EditedTaskDto:
        """Edit the task, or report `unchanged` when the inputs already match.

        Raises:
            UnknownTask: If the task does not exist.
            UnknownPlan: If the task belongs to no plan.
            PlanSealed: If the plan was compiled from a file.
            TaskStarted: If anything was claimed, delivered or decided on the task.
            InvalidPlan: If a check fails; nothing changed.
            InvalidTicket: If the ticket fields are not a valid reference.
        """
        async with self.uow.write() as repository:
            task = await repository.find_task(command.id)
            if task is None:
                raise UnknownTask(f"Task {command.id!r} does not exist.")
            plan_id = await repository.plan_of(task.id)
            plan = None if plan_id is None else await repository.find_plan(plan_id)
            if plan is None:
                raise UnknownPlan(f"Task {task.id!r} belongs to no plan.")
            if not plan.open:
                raise PlanSealed(
                    f"Plan {plan.id!r} was compiled from a file; task {task.id!r} cannot be "
                    "edited: edit the plan file and compile a new plan.",
                    next_steps=(
                        "Edit the plan file, run 'orca-planner plan delete "
                        f"{plan.id} --force --yes', then compile it again.",
                    ),
                )
            task.ensure_unstarted()
            project = (
                task.project
                if command.project is None
                else ProjectRef.from_text(command.project, self.flavour)
            )
            ticket = (
                TicketRef.from_fields(command.ticket)
                if command.ticket is not None
                else None
                if command.no_ticket
                else task.ticket
            )
            linked = plan
            if command.takes is not None:
                wanted: dict[str, list[str]] = {}
                for producer, output in command.takes:
                    wanted.setdefault(producer, []).append(output)
                linked = plan.with_links_into(task.id, wanted)
            request = task.request if command.request is None else command.request
            workflow = command.workflow or (task.workflow.ref if task.workflow else None)
            params = (
                dict(command.params)
                if command.workflow is not None or task.workflow is None
                else {**task.workflow.params, **command.params}
            )
            if params and workflow is None:
                raise _invalid(
                    [
                        PlanIssue(
                            message="--param needs a workflow: the task has none and "
                            "--workflow was not given",
                            task=task.id,
                        )
                    ]
                )
            built = build_member(
                self.catalog,
                task.id,
                request,
                workflow,
                params,
                hitl=task.hitl,
                imports=linked.imports_of(task.id),
                ticket=ticket,
            )
            if (
                built.task is not None
                and task_inputs(built.task) == task_inputs(task)
                and built.task.same_content(task)
                and project == task.project
                and linked.same_as(plan)
            ):
                return EditedTaskDto(
                    id=task.id,
                    plan_id=plan.id,
                    outcome="unchanged",
                    workflow=_ref(task),
                    project=task.project.display if task.project else None,
                )
            members: dict[str, Task] = {}
            for member_id in plan.tasks:
                found = await repository.find_task(member_id)
                if found is not None:
                    members[member_id] = found
            if built.task is not None:
                members[task.id] = built.task
            if issues := [*built.issues, *check_link_outputs(linked, members)] or built.unsupplied:
                raise _invalid(issues)
            replacement = built.task
            assert replacement is not None  # no issue was raised, so the task was built
            before = deepcopy(task)
            task.rebuild(replacement)
            task.move_to_project(project)
            task.link_ticket(ticket)
            old_refs, new_refs = _refs(before), _refs(task)
            for ref in new_refs:
                if ref not in old_refs:
                    # Pin before saving: a stale pin only freezes a version.
                    self.catalog.pin(ref, task.id)
            await repository.save_task(task)
            await repository.log(task.id, transitions(before, task))
            if not linked.same_as(plan):
                await repository.save_plan(linked)
            for ref in old_refs:
                if ref not in new_refs:
                    self.catalog.release(ref, task.id, before.project)
            return EditedTaskDto(
                id=task.id,
                plan_id=plan.id,
                outcome="edited",
                workflow=_ref(task),
                project=task.project.display if task.project else None,
            )


def _ref(task: Task) -> str | None:
    return task.workflow.ref if task.workflow else None
