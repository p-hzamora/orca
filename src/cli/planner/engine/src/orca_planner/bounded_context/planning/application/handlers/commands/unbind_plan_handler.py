"""Forget the workspace that coordinates a plan."""

from dataclasses import dataclass

from orca_planner.bounded_context.planning.application.dtos.unbound_plan_dto import UnboundPlanDto
from orca_planner.bounded_context.planning.application.handlers.commands.plan_members import (
    plan_members,
)
from orca_planner.bounded_context.planning.application.ports.i_workspace_receipts import (
    IWorkspaceReceipts,
)
from orca_planner.bounded_context.planning.application.ports.transactions.i_planning_unit_of_work import (
    IPlanningUnitOfWork,
)
from orca_planner.bounded_context.planning.domain.services.plan_deletion import refuse_active_step
from orca_planner.exceptions.planning_errors import UnknownPlan, UnknownTask
from orca_planner.utils import FrozenObject


class UnbindPlan(FrozenObject):
    plan_id: str


@dataclass
class UnbindPlanHandler:
    """Remove the plan's workspace receipt; the workspace itself is left alone."""

    uow: IPlanningUnitOfWork
    receipts: IWorkspaceReceipts

    async def handle(self, command: UnbindPlan) -> UnboundPlanDto:
        """Unbind the plan; `unchanged` when it had no workspace.

        Raises:
            UnknownPlan: If the plan does not exist.
            PlanStepActive: If a step of the plan is claimed.
        """
        try:
            async with self.uow.write() as repository:
                plan = await repository.find_plan(command.plan_id)
                if plan is None:
                    raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.")
                # The receipts lock is taken inside the store write, never the reverse.
                async with self.receipts.exclusive(plan.id):
                    receipt = self.receipts.find(plan.id)
                    if receipt is None:
                        return UnboundPlanDto(plan_id=plan.id, workspace=None, outcome="unchanged")
                    refuse_active_step(plan, await plan_members(repository, plan))
                    self.receipts.remove(plan.id)
                    return UnboundPlanDto(
                        plan_id=plan.id, workspace=receipt.worktree, outcome="unbound"
                    )
        except UnknownTask as error:  # no store yet: no plan either
            raise UnknownPlan(f"Plan {command.plan_id!r} does not exist.") from error
