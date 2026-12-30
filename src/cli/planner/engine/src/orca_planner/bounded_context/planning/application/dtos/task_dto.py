from collections import Counter
from dataclasses import dataclass, field
from typing import Literal, Self

from orca_planner.bounded_context.planning.application.dtos.step_dto import (
    AttemptDto,
    StepDto,
    StepSpecDto,
    WorkerPreferenceDto,
)
from orca_planner.bounded_context.planning.domain.entities.project_ref import ProjectRef
from orca_planner.bounded_context.planning.domain.entities.task import Task
from orca_planner.bounded_context.planning.domain.entities.ticket_ref import TicketRef


@dataclass(frozen=True)
class GateDto:
    kind: str
    requires: tuple[str, ...]
    branches: dict[str, tuple[str, ...]]
    resolution: str | None
    skipped: bool
    label: str = ""
    decider: str = "person"
    step_definition: str | None = None
    reason: str | None = None
    loops: dict[str, tuple[str, ...]] = field(default_factory=dict)
    when: dict[str, str] = field(default_factory=dict)
    max_loops: int = 3
    rounds: int = 0
    worker: WorkerPreferenceDto | None = None

    @property
    def options(self) -> tuple[str, ...]:
        if self.kind == "approval":
            return ("approved", "rejected") if "rejected" in self.branches else ("approved",)
        return tuple(self.branches)


@dataclass(frozen=True)
class TicketDto:
    """The tracker ticket a task comes from."""

    provider: str
    key: str
    url: str
    title: str
    account: str

    @classmethod
    def of(cls, ticket: TicketRef | None) -> Self | None:
        if ticket is None:
            return None
        return cls(ticket.provider, ticket.key, ticket.url, ticket.title, ticket.account)


@dataclass(frozen=True)
class TaskDto:
    id: str
    # None only for an orphan task: a create or compile was interrupted before the plan was
    # saved, and repeating it adopts the task.
    plan_id: str | None
    request: str
    hitl: bool
    workflow: str | None
    params: dict[str, str]
    next_step: str
    outcome: Literal["saved", "unchanged", "current"]

    steps: dict[str, StepDto]
    sealed: bool
    ready: tuple[str, ...]
    gates: dict[str, GateDto]
    # Problems that did not stop the command, such as an unreachable memory store.
    warnings: tuple[str, ...] = ()
    # Composed tasks only: every workflow version, the instance paths and their drawing.
    pins: tuple[str, ...] = ()
    instances: dict[str, str] = field(default_factory=dict)
    mermaid: str = ""
    paths: tuple[str, ...] = ()
    # Sealed, and every step and gate completed or skipped.
    finished: bool = False
    # The project directory the task runs in; None for a task that predates projects.
    project: str | None = None
    project_key: str | None = None
    ticket: TicketDto | None = None

    def to_project_ref(self) -> ProjectRef | None:
        if self.project is None or self.project_key is None:
            return None
        return ProjectRef(key=self.project_key, display=self.project)

    @classmethod
    def from_task(
        cls,
        task: Task,
        outcome: Literal["saved", "unchanged", "current"],
        warnings: tuple[str, ...] = (),
        *,
        plan_id: str | None,
    ) -> Self:
        instances = dict(task.workflow.instances) if task.workflow else {}
        return cls(
            task.id,
            plan_id,
            task.request,
            task.hitl,
            task.workflow.ref if task.workflow else None,
            dict(task.workflow.params) if task.workflow else {},
            task.next_step,
            outcome,
            {
                k: StepDto(
                    spec=StepSpecDto.model_validate(s.spec),
                    blockers=task.blockers(k),
                    status=task.status(k),
                    attempts=tuple(AttemptDto.model_validate(a) for a in s.attempts),
                    children=s.children,
                    split_reason=s.split_reason,
                    worker=(
                        None if s.worker is None else WorkerPreferenceDto.model_validate(s.worker)
                    ),
                )
                for k, s in task.steps.items()
            },
            task.sealed,
            task.ready,
            {
                k: GateDto(
                    g.kind,
                    g.requires,
                    g.branches,
                    g.resolution,
                    k in task.skipped,
                    g.label,
                    g.decider,
                    g.step_definition,
                    g.reason,
                    dict(g.loops),
                    dict(g.when),
                    g.max_loops,
                    g.rounds,
                    None if g.worker is None else WorkerPreferenceDto.model_validate(g.worker),
                )
                for k, g in task.gates.items()
            },
            warnings,
            task.workflow.refs() if task.workflow and instances else (),
            instances,
            finished=task.finished,
            project=task.project.display if task.project else None,
            project_key=task.project.key if task.project else None,
            ticket=TicketDto.of(task.ticket),
        )


@dataclass(frozen=True)
class TaskSummaryDto:
    """One line of the task list: enough to pick a task and see what it waits for."""

    id: str
    plan_id: str | None  # None only for an orphan task, as in `TaskDto`
    request: str
    hitl: bool
    workflow: str | None
    next_step: str
    sealed: bool
    statuses: dict[str, int]
    ready: tuple[str, ...]
    waiting: tuple[str, ...]
    workers: int  # claimed steps given to an Orca worker
    project: str | None = None
    ticket: TicketDto | None = None

    @classmethod
    def from_task(cls, task: Task, *, plan_id: str | None) -> Self:
        return cls(
            task.id,
            plan_id,
            task.request,
            task.hitl,
            task.workflow.ref if task.workflow else None,
            task.next_step,
            task.sealed,
            dict(sorted(Counter(task.status(k) for k in task.steps).items())),
            task.ready,
            task.waiting,
            sum(
                task.status(key) == "claimed"
                and bool(step.attempts)
                and step.attempts[-1].dispatch is not None
                for key, step in task.steps.items()
            ),
            task.project.display if task.project else None,
            TicketDto.of(task.ticket),
        )


@dataclass(frozen=True)
class TaskListDto:
    tasks: tuple[TaskSummaryDto, ...]
