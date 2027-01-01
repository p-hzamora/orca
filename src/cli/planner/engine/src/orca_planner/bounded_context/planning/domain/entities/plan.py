"""The plan aggregate: a set of tasks joined by links. It does not know the tasks themselves."""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from typing import Final

from orca_planner.bounded_context.planning.domain.entities.identifiers import (
    ENTITY_ID,
    require_text,
)
from orca_planner.bounded_context.planning.domain.entities.link import Link, LinkMode
from orca_planner.bounded_context.planning.domain.entities.worker_preference import (
    WorkerPreference,
    edited_preference,
)
from orca_planner.exceptions.planning_errors import (
    InvalidIdentifier,
    InvalidPlan,
    PlanStopped,
    SealedPlanEdit,
    TaskOutputsUsed,
)

# Same grammar as task IDs: lowercase, 1-64, path-safe.
PLAN_ID: Final = ENTITY_ID


@dataclass(frozen=True, slots=True, kw_only=True)
class PlanIssue:
    """One problem found while validating a plan. Never raised alone."""

    message: str
    task: str | None = None
    node: str | None = None  # a decision or step node inside the task
    output: str | None = None

    def as_error(self) -> dict[str, object]:
        """The error shape of InvalidPlan; the parser adds `line`."""
        return {
            "task": self.task,
            "node": self.node,
            "output": self.output,
            "line": None,
            "message": self.message,
        }


@dataclass(frozen=True, slots=True, kw_only=True)
class Plan:
    """A set of tasks joined by links. Immutable: a change means a new plan.

    A compiled plan is sealed: its tasks come from one file. An `open` plan starts empty
    (`Plan.empty`) and grows one task at a time (`with_task`).
    """

    id: str
    hitl: bool  # the policy; each task keeps a copy made when it is created
    tasks: tuple[str, ...]  # task IDs in file order
    links: tuple[Link, ...]  # in file order; at most one per (from_task, to_task)
    open: bool = False  # True when tasks may still be added
    name: str = ""  # empty = unset
    description: str = ""  # empty = unset
    # Tasks that write the same files run together, each in its own worktree; merged later.
    parallel_tasks: bool = False
    # Default agents: the plan and task coordinators, and the steps that name none.
    coordinator: WorkerPreference | None = None
    worker: WorkerPreference | None = None
    # A person stopped it: running steps may settle, but none starts until it is resumed.
    stopped: bool = False

    @classmethod
    def check(
        cls, tasks: Sequence[str], links: Sequence[Link], *, require_tasks: bool = True
    ) -> list[PlanIssue]:
        """Structural issues, all of them.

        Args:
            tasks: Task IDs in plan order.
            links: The links between them.
            require_tasks: Whether an empty plan is an issue; an open plan is exempt.

        Returns:
            One issue per problem found; empty when the structure is sound.
        """
        issues: list[PlanIssue] = []
        if require_tasks and not tasks:
            issues.append(PlanIssue(message="a plan needs at least one task"))
        seen: set[str] = set()
        for task in tasks:
            if not ENTITY_ID.fullmatch(task):
                issues.append(PlanIssue(message="task ID is not a valid identifier", task=task))
            if task in seen:
                issues.append(PlanIssue(message="task is listed twice", task=task))
            seen.add(task)
        successors: dict[str, set[str]] = {task: set() for task in seen}
        pairs: set[tuple[str, str]] = set()
        for link in links:
            unknown = [t for t in (link.from_task, link.to_task) if t not in seen]
            for task in unknown:
                issues.append(PlanIssue(message="link names an unknown task", task=task))
            if unknown:
                continue
            if link.from_task == link.to_task:
                issues.append(
                    PlanIssue(message="a task cannot depend on itself", task=link.from_task)
                )
                continue
            pair = (link.from_task, link.to_task)
            if pair in pairs:
                issues.append(
                    PlanIssue(
                        message=f"link {link.from_task} -> {link.to_task} is declared twice",
                        task=link.to_task,
                    )
                )
                continue
            pairs.add(pair)
            successors[link.from_task].add(link.to_task)
        for link in links:
            if link.mode is LinkMode.AFTER_OUTPUT and not link.outputs:
                issues.append(
                    PlanIssue(
                        message=f"after-output link {link.from_task} -> {link.to_task} "
                        "needs at least one output",
                        task=link.to_task,
                    )
                )
            for output in link.outputs:
                if not output.strip():
                    issues.append(
                        PlanIssue(message="link output must not be blank", task=link.to_task)
                    )
        for task in dict.fromkeys(tasks):
            if task in cls._reachable(successors, task):
                issues.append(PlanIssue(message="is part of a dependency cycle", task=task))
        return issues

    @staticmethod
    def _reachable(successors: Mapping[str, set[str]], start: str) -> set[str]:
        found: set[str] = set()
        stack = list(successors.get(start, ()))
        while stack:
            node = stack.pop()
            if node not in found:
                found.add(node)
                stack.extend(successors.get(node, ()))
        return found

    @classmethod
    def create(
        cls,
        plan_id: str,
        *,
        hitl: bool,
        tasks: Sequence[str],
        links: Sequence[Link],
        parallel_tasks: bool = False,
    ) -> "Plan":
        """Validate the ID, then `check`; raise InvalidPlan listing every issue.

        Raises:
            EmptyDocument: If the plan ID is blank.
            InvalidIdentifier: If the plan ID breaks the identifier grammar.
            InvalidPlan: If the tasks and links have any structural issue.
        """
        require_text(plan_id, "Plan ID")
        if not PLAN_ID.fullmatch(plan_id):
            raise InvalidIdentifier("Plan ID", plan_id)
        if issues := cls.check(tasks, links):
            raise InvalidPlan.of([issue.as_error() for issue in issues])
        return cls(
            id=plan_id,
            hitl=hitl,
            tasks=tuple(tasks),
            links=tuple(links),
            parallel_tasks=parallel_tasks,
        )

    @classmethod
    def empty(
        cls,
        plan_id: str,
        *,
        hitl: bool,
        name: str = "",
        description: str = "",
        parallel_tasks: bool = False,
        coordinator: WorkerPreference | None = None,
        worker: WorkerPreference | None = None,
    ) -> "Plan":
        """An open plan with no tasks; only the ID is checked. Text is stored verbatim."""
        require_text(plan_id, "Plan ID")
        if not PLAN_ID.fullmatch(plan_id):
            raise InvalidIdentifier("Plan ID", plan_id)
        return cls(
            id=plan_id,
            hitl=hitl,
            tasks=(),
            links=(),
            open=True,
            name=name,
            description=description,
            parallel_tasks=parallel_tasks,
            coordinator=coordinator,
            worker=worker,
        )

    def ensure_editable(self) -> None:
        """Raise SealedPlanEdit unless the plan is open."""
        if not self.open:
            raise SealedPlanEdit(self.id)

    def edited(
        self,
        *,
        name: str | None = None,
        description: str | None = None,
        hitl: bool | None = None,
        parallel_tasks: bool | None = None,
    ) -> "Plan":
        """The plan with each given setting replaced; None keeps it and "" clears text.

        Raises:
            SealedPlanEdit: If the plan is not open.
        """
        self.ensure_editable()
        return replace(
            self,
            name=self.name if name is None else name,
            description=self.description if description is None else description,
            hitl=self.hitl if hitl is None else hitl,
            parallel_tasks=self.parallel_tasks if parallel_tasks is None else parallel_tasks,
        )

    def with_agents(
        self,
        *,
        coordinator_model: str | None = None,
        coordinator_effort: str | None = None,
        worker_model: str | None = None,
        worker_effort: str | None = None,
    ) -> "Plan":
        """The plan with its default agents replaced; None keeps a value and "" clears it.

        A sealed plan takes them too: they say who runs the work, not what the work is.

        Raises:
            UnknownWorkerModel: If a model has no known agent prefix.
        """
        return replace(
            self,
            coordinator=edited_preference(self.coordinator, coordinator_model, coordinator_effort),
            worker=edited_preference(self.worker, worker_model, worker_effort),
        )

    def with_task(self, task_id: str, links: Sequence[Link]) -> "Plan":
        """The plan plus one task and the links into it; raise InvalidPlan on any issue.

        Links may only point into the new task from tasks already here, so a cycle cannot
        form; the structural check still runs over the union.
        """
        issues = self.check([*self.tasks, task_id], [*self.links, *links])
        issues += [
            PlanIssue(
                message="an added task can only take outputs of the tasks already in the plan",
                task=link.to_task,
                output=", ".join(link.outputs) or None,
            )
            for link in links
            if link.to_task != task_id
        ]
        if issues:
            raise InvalidPlan.of([issue.as_error() for issue in issues])
        return replace(self, tasks=(*self.tasks, task_id), links=(*self.links, *links))

    def with_links_into(self, task_id: str, takes: Mapping[str, Sequence[str]]) -> "Plan":
        """The plan with the links into one task replaced by `takes`, producer to outputs.

        A producer that keeps a link keeps its mode and metadata; a new one gets the defaults
        of `task create --takes`. Kept links stay where they are and new ones follow, by
        producer ID, so the order of the flags never shows. The tasks are then put in an order
        that respects the links, moving only the producers that now have to come earlier.

        Raises:
            SealedPlanEdit: If the plan is not open.
            InvalidPlan: If a producer is unknown, is the task itself, or closes a cycle.
        """
        self.ensure_editable()
        current = {link.from_task: link for link in self.links_into(task_id)}
        wanted = {producer: set(outputs) for producer, outputs in takes.items()}
        incoming: list[Link] = []
        for link in self.links_into(task_id):
            if link.from_task in wanted:
                kept = tuple(o for o in link.outputs if o in wanted[link.from_task])
                added = sorted(wanted[link.from_task] - set(link.outputs))
                incoming.append(replace(link, outputs=(*kept, *added)))
        incoming += [
            Link(from_task=producer, to_task=task_id, outputs=tuple(sorted(wanted[producer])))
            for producer in sorted(wanted.keys() - current.keys())
        ]
        links = (*(x for x in self.links if x.to_task != task_id), *incoming)
        if issues := self.check(self.tasks, links):
            raise InvalidPlan.of([issue.as_error() for issue in issues])
        return replace(self, links=links, tasks=self._dependency_order(links))

    def _dependency_order(self, links: Sequence[Link]) -> tuple[str, ...]:
        """The tasks, each after the tasks it takes from; already-valid order is unchanged.

        A task that nothing forces to move keeps its place: producers are pulled in front of
        their first consumer, in their own plan order.
        """
        position = {task: i for i, task in enumerate(self.tasks)}
        needs: dict[str, list[str]] = {task: [] for task in self.tasks}
        for link in links:
            needs[link.to_task].append(link.from_task)
        done: dict[str, None] = {}
        for root in self.tasks:
            stack = [(root, iter(sorted(needs[root], key=position.__getitem__)))]
            queued = {root}
            while stack:
                task, pending = stack[-1]
                if (after := next((n for n in pending if n not in done), None)) is not None:
                    if after not in queued:
                        queued.add(after)
                        stack.append((after, iter(sorted(needs[after], key=position.__getitem__))))
                    continue
                stack.pop()
                done.setdefault(task)
        return tuple(done)

    def without_task(self, task_id: str) -> "Plan":
        """The plan minus one task and its links.

        Raises:
            SealedPlanEdit: If the plan is not open.
            TaskOutputsUsed: If other tasks take what the task produces.
        """
        self.ensure_editable()
        if used_by := [link.to_task for link in self.links_from(task_id) if link.outputs]:
            raise TaskOutputsUsed(task_id, self.id, used_by)
        return replace(
            self,
            tasks=tuple(task for task in self.tasks if task != task_id),
            links=tuple(x for x in self.links if task_id not in (x.from_task, x.to_task)),
        )

    def with_stopped(self, stopped: bool) -> "Plan":
        """The plan stopped or resumed; a compiled plan too, since its work stays the same."""
        return replace(self, stopped=stopped)

    def ensure_running(self) -> None:
        """Raise PlanStopped while the plan is stopped."""
        if self.stopped:
            raise PlanStopped(self.id)

    def order(self) -> tuple[str, ...]:
        """Topological order of tasks, ties broken by position in `tasks`."""
        waiting = {task: {link.from_task for link in self.links_into(task)} for task in self.tasks}
        position = {task: i for i, task in enumerate(self.tasks)}
        order: list[str] = []
        while ready := sorted(
            (t for t, deps in waiting.items() if not deps), key=position.__getitem__
        ):
            task = ready[0]
            order.append(task)
            del waiting[task]
            for deps in waiting.values():
                deps.discard(task)
        return tuple(order)

    def imports_of(self, task_id: str) -> tuple[str, ...]:
        """Sorted unique outputs the task consumes, in both modes; the value for `Task.imports`."""
        return tuple(sorted({o for link in self.links_into(task_id) for o in link.outputs}))

    def links_into(self, task_id: str) -> tuple[Link, ...]:
        """Links whose consumer is the task, in link order."""
        return tuple(link for link in self.links if link.to_task == task_id)

    def links_from(self, task_id: str) -> tuple[Link, ...]:
        """Links whose producer is the task, in link order."""
        return tuple(link for link in self.links if link.from_task == task_id)

    def same_as(self, other: "Plan") -> bool:
        """Same id, settings and tasks in the same order, and the same set of links."""
        return (
            (self.id, self.tasks, self.open)
            == (
                other.id,
                other.tasks,
                other.open,
            )
            and self.same_settings(other)
            and set(self.links) == set(other.links)
        )

    def same_settings(self, other: "Plan") -> bool:
        """Same hitl, parallel tasks, default agents, name and description."""
        return (
            self.hitl,
            self.parallel_tasks,
            self.coordinator,
            self.worker,
            self.name,
            self.description,
        ) == (
            other.hitl,
            other.parallel_tasks,
            other.coordinator,
            other.worker,
            other.name,
            other.description,
        )
