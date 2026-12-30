from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.deleted_task_dto import DeletedTaskDto
from orca_planner.bounded_context.planning.application.ports.i_evidence_archive import (
    IEvidenceArchive,
)
from orca_planner.bounded_context.planning.application.ports.i_workflows import (
    IWorkflowCatalog,
    ReleasedDto,
)
from orca_planner.bounded_context.planning.application.ports.i_workspace_receipts import (
    IWorkspaceReceipts,
)
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.entities.plan import Plan
from orca_planner.bounded_context.planning.domain.services.plan_deletion import refuse_active_task
from orca_planner.exceptions.planning_errors import TaskUnfinished, UnknownTask
from orca_planner.utils import FrozenObject


class DeleteTask(FrozenObject):
    id: str
    force: bool = False
    # False reports what would go and changes nothing: the safe default.
    apply: bool = False


@dataclass
class DeleteTaskHandler:
    """Delete a task and take it out of its plan.

    It writes one Plan and one Task in one unit of work: a named exception to "one aggregate
    per transaction", like `DeletePlanHandler`. The store saves the plan before it removes the
    task, so a crash in between leaves a task without a plan, and a repeat deletes that.
    """

    uow: IPlanningUnitOfWork
    catalog: IWorkflowCatalog
    archive: IEvidenceArchive
    receipts: IWorkspaceReceipts

    async def handle(self, command: DeleteTask) -> DeletedTaskDto:
        """Delete the task, or report what deleting it would remove.

        Raises:
            UnknownTask: If the task does not exist.
            SealedPlanEdit: If its plan was compiled from a file.
            PlanStepActive: If a step of the task is claimed (even with `force`).
            TaskOutputsUsed: If other tasks take what it produces (even with `force`).
            TaskUnfinished: If it has unfinished work and `force` is false.
        """
        async with self.uow.write() as repository:
            task = await repository.find_task(command.id)
            if task is None:
                raise UnknownTask(f"Task {command.id!r} does not exist.")
            plan_id = await repository.plan_of(command.id)
            plan = None if plan_id is None else await repository.find_plan(plan_id)
            remaining: Plan | None = None
            waited_by: tuple[str, ...] = ()
            if plan is not None:
                plan.ensure_editable()
                refuse_active_task(plan, task)
                remaining = plan.without_task(command.id)
                waited_by = tuple(link.to_task for link in plan.links_from(command.id))
            if not task.finished and not command.force:
                raise TaskUnfinished(command.id, task.next_step)
            refs = task.workflow.refs() if task.workflow else ()
            receipt = self.receipts.find(command.id, "task") is not None
            if not command.apply:
                held = [self.catalog.holds(ref, command.id, task.project) for ref in refs]
                return DeletedTaskDto(
                    task_id=command.id,
                    evidence_files=self.archive.count(command.id),
                    pins=sum(h.pins for h in held),
                    runs=sum(h.runs for h in held),
                    plan_id=plan_id,
                    waited_by=waited_by,
                    receipt=receipt,
                    outcome="planned",
                )
            released: list[ReleasedDto] = [
                self.catalog.release(ref, command.id, task.project) for ref in refs
            ]
            files = self.archive.discard(command.id)
            if receipt:
                # The receipts lock is taken inside the store write, never the reverse.
                async with self.receipts.exclusive(command.id, "task"):
                    self.receipts.remove(command.id, "task")
            if remaining is not None:
                await repository.save_plan(remaining)
            # The record goes last: a crash before this leaves the task, and a repeat finishes.
            await repository.delete_task(command.id)
            return DeletedTaskDto(
                task_id=command.id,
                evidence_files=files,
                pins=sum(r.pins for r in released),
                runs=sum(r.runs for r in released),
                plan_id=plan_id,
                waited_by=waited_by,
                receipt=receipt,
                outcome="deleted",
            )
