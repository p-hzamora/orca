"""The task aggregate: a step graph built from one workflow, with its gates and evidence."""

from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from graphlib import CycleError, TopologicalSorter
from typing import Final

from orca_planner.bounded_context.planning.domain.entities.file_lock import (
    COMMIT_LOCK,
    LockHolder,
    clashing,
    lock_path,
)
from orca_planner.bounded_context.planning.domain.entities.gate import Gate
from orca_planner.bounded_context.planning.domain.entities.identifiers import (
    ENTITY_ID,
    require_text,
)
from orca_planner.bounded_context.planning.domain.entities.project_ref import ProjectRef
from orca_planner.bounded_context.planning.domain.entities.step import (
    Attempt,
    Binding,
    Dispatch,
    Evidence,
    Step,
    StepSpec,
)
from orca_planner.bounded_context.planning.domain.entities.ticket_ref import TicketRef
from orca_planner.bounded_context.planning.domain.entities.worker_placement import (
    WorkerPlacement,
)
from orca_planner.bounded_context.planning.domain.entities.worker_preference import (
    edited_preference,
)
from orca_planner.exceptions.planning_errors import (
    DispatchConflict,
    InvalidIdentifier,
    LockWaitRefused,
    MissingOrcaRepo,
    PathsLocked,
    TaskStarted,
    WorkerNotStopped,
    WorkflowGate,
)
from orca_planner.shared.paths import conflicts, within

TASK_ID: Final = ENTITY_ID


@dataclass(frozen=True, slots=True, kw_only=True)
class WorkflowPin:
    """The workflow version a task was built from, with the parameter values it used."""

    ref: str
    params: dict[str, str] = field(default_factory=dict)
    # Nested workflow instances: path -> "id@version"; "" is the top. Empty for a flat task.
    instances: dict[str, str] = field(default_factory=dict)

    def same_id(self, other: "WorkflowPin | None") -> bool:
        return other is not None and self.ref.partition("@")[0] == other.ref.partition("@")[0]

    def refs(self) -> tuple[str, ...]:
        """Distinct workflow versions: the top ref first, then each instance in path order."""
        return tuple(dict.fromkeys([self.ref, *self.instances.values()]))


def _moved(value: str, old: str, new: str) -> str:
    """Swap the leading folder of a path-like reference, whichever separator it uses."""
    for sep in ("/", "\\"):
        if value == old or value.startswith(old + sep):
            return new + value[len(old) :]
    return value


@dataclass
class Task:
    id: str
    request: str
    # Human in the loop: approvals wait for a person and decisions may stay open until run
    # time. Without it, approvals pass on evidence and every decision is settled up front.
    hitl: bool
    workflow: WorkflowPin | None = None

    steps: dict[str, Step] = field(default_factory=dict)
    sealed: bool = False
    gates: dict[str, Gate] = field(default_factory=dict)
    # Step inputs another task hands over through a plan link. No step of this task
    # produces them. Sorted and unique; empty for every task outside a plan.
    imports: tuple[str, ...] = ()
    # Global-context names -> the producers behind them. None: every step output is global.
    exports: dict[str, tuple[Binding, ...]] | None = None
    # The project the task runs in; None for a task created before projects were recorded.
    project: ProjectRef | None = None
    # The tracker ticket the request comes from; its text is part of `request`.
    ticket: TicketRef | None = None

    @classmethod
    def create(
        cls,
        task_id: str,
        request: str,
        *,
        hitl: bool,
        workflow: WorkflowPin | None = None,
        project: ProjectRef | None = None,
        ticket: TicketRef | None = None,
    ) -> "Task":
        require_text(task_id, "Task ID")
        if not TASK_ID.fullmatch(task_id):
            raise InvalidIdentifier("Task ID", task_id)
        require_text(request, "Request")
        return cls(
            id=task_id,
            request=request,
            hitl=hitl,
            workflow=workflow,
            project=project,
            ticket=ticket,
        )

    def started_reason(self) -> str | None:
        """Why the task can no longer be rebuilt, or None while nothing has been done on it.

        Checked in order: evidence delivered, a claim (a failed attempt counts, a cancelled one
        does not), a decision
        a person or agent settled or a loop taken. Decisions a workflow rule settled and
        approvals passed on evidence in a task without a human in the loop are not work.
        """
        for key, step in self.steps.items():
            if any(attempt.evidence is not None for attempt in step.attempts):
                return f"evidence on step {key!r}"
        for key, step in self.steps.items():
            if any(not attempt.cancelled for attempt in step.attempts):
                return f"claim on step {key!r}"
        for key, gate in self.gates.items():
            settled = (
                gate.resolution is not None
                and gate.decider != "rule"
                and (gate.kind == "decision" or self.hitl)
            )
            if settled or gate.rounds > 0:
                return f"decision {key!r} resolved"
        return None

    def ensure_unstarted(self) -> None:
        """Raise TaskStarted when anything was claimed, delivered or decided on the task."""
        if (reason := self.started_reason()) is not None:
            raise TaskStarted(self.id, reason)

    def rebuild(self, replacement: "Task") -> bool:
        """Replace the request, workflow and steps with those of a freshly built task.

        Only an unstarted task is rebuilt. The replacement must carry the same ID and
        human-in-the-loop setting, and its steps must be sealed (a compiled workflow).

        Returns:
            False, changing nothing, when request, workflow pin and imports already match.

        Raises:
            TaskStarted: If the task has started.
            WorkflowGate: If the replacement is another task, or has unsealed steps.
        """
        self.ensure_unstarted()
        if replacement.id != self.id:
            raise WorkflowGate(f"Cannot rebuild task {self.id!r} from task {replacement.id!r}.")
        if replacement.hitl != self.hitl:
            raise WorkflowGate("A rebuilt task keeps its human-in-the-loop setting.")
        if replacement.steps and not replacement.sealed:
            raise WorkflowGate("The replacement step graph is not sealed.")
        if self.request == replacement.request and self.same_content(replacement):
            return False
        same_flow = self.workflow is not None and self.workflow.same_id(replacement.workflow)
        for key, step in replacement.steps.items():
            if same_flow and key in self.steps:
                step.worker = self.steps[key].worker
        self.request = replacement.request
        self.workflow = replacement.workflow
        self.steps = replacement.steps
        self.sealed = replacement.sealed
        self.gates = replacement.gates
        self.imports = replacement.imports
        self.exports = replacement.exports
        return True

    def same_content(self, other: "Task") -> bool:
        """Whether both run the same workflow version with the same steps and decisions."""

        def content(task: "Task") -> tuple[object, ...]:
            specs = {key: step.spec for key, step in task.steps.items()}
            return task.workflow, task.imports, task.exports, specs, task.gates

        return content(self) == content(other)

    def refresh(self, replacement: "Task") -> tuple[tuple[str, ...], tuple[str, ...]]:
        """Give the steps and decisions that have not run the text of a freshly built task.

        For a task that has started: its graph, artifacts and finished work stay as they are.

        Returns:
            The nodes that changed, and the nodes that differ but have already run.

        Raises:
            WorkflowGate: If the replacement does not have the same graph and artifacts.
        """

        def shape(task: "Task") -> tuple[object, ...]:
            steps = {
                key: (s.spec.inputs, s.spec.outputs, s.spec.requires, s.spec.bindings)
                for key, s in task.steps.items()
            }
            gates = {
                key: (g.kind, g.requires, g.branches, g.loops, g.decider)
                for key, g in task.gates.items()
            }
            return task.imports, task.exports, steps, gates

        if shape(self) != shape(replacement):
            raise WorkflowGate(
                "The workflow's steps, connections or artifacts changed after this task started."
            )
        changed: list[str] = []
        kept: list[str] = []
        for key, step in self.steps.items():
            spec = replacement.steps[key].spec
            if step.spec == spec:
                continue
            if step.children or step.status in ("claimed", "completed"):
                kept.append(key)
                continue
            step.spec = spec
            changed.append(key)
        for key, gate in self.gates.items():
            new = replacement.gates[key]
            fields = ("label", "step_definition", "objective", "instructions", "when", "worker")
            if all(getattr(gate, name) == getattr(new, name) for name in fields):
                continue
            if gate.resolution is not None:
                kept.append(key)
                continue
            for name in fields:
                setattr(gate, name, getattr(new, name))
            changed.append(key)
        return tuple(changed), tuple(kept)

    def choose_worker(self, step_id: str, model: str | None, effort: str | None) -> bool:
        """Choose who runs a step in this task only; an empty model goes back to the workflow's.

        Raises:
            WorkflowGate: If the step runs, is done, or was split into other steps.
        """
        step = self.step(step_id)
        if step.children or step.status in ("claimed", "completed"):
            state = "split into other steps" if step.children else step.status
            raise WorkflowGate(f"Step {step_id!r} is {state}; its worker cannot change now.")
        chosen = edited_preference(step.worker, model, effort)
        if chosen == step.worker:
            return False
        step.worker = chosen
        return True

    def move_to_project(self, project: ProjectRef | None) -> bool:
        """Point an unstarted task at another project; False when it already is there.

        Raises:
            TaskStarted: If the task has started.
        """
        self.ensure_unstarted()
        if self.project == project:
            return False
        self.project = project
        return True

    def link_ticket(self, ticket: TicketRef | None) -> bool:
        """Point an unstarted task at another ticket, or at none; False when nothing changes.

        Raises:
            TaskStarted: If the task has started.
        """
        self.ensure_unstarted()
        if self.ticket == ticket:
            return False
        self.ticket = ticket
        return True

    def adopt_project(self, project: ProjectRef) -> bool:
        """Fill the project only when none is recorded, in any state (store import)."""
        if self.project is not None:
            return False
        self.project = project
        return True

    def relocate_evidence(self, old_folder: str, new_folder: str) -> int:
        """Rewrite evidence output paths under `old_folder` to `new_folder`; returns the count."""
        changed = 0
        for step in self.steps.values():
            for attempt in step.attempts:
                if attempt.evidence is None:
                    continue
                for name, value in attempt.evidence.outputs.items():
                    moved = _moved(value, old_folder, new_folder)
                    if moved != value:
                        attempt.evidence.outputs[name] = moved
                        changed += 1
        return changed

    @property
    def open_gates(self) -> tuple[str, ...]:
        """Decisions and approvals nobody has resolved, without those on a skipped branch."""
        skipped = self.skipped
        return tuple(k for k, g in self.gates.items() if g.resolution is None and k not in skipped)

    @property
    def next_step(self) -> str:
        done = all(self.status(k) in {"completed", "skipped"} for k in self.steps)
        if self.sealed and done and not self.open_gates:
            return "review"
        return "execution" if self.sealed else "decomposition"

    def put(self, spec: StepSpec) -> bool:
        spec.validate()
        previous = self.steps.get(spec.id)
        if previous and previous.spec == spec:
            return False
        if self.sealed:
            raise WorkflowGate("The step graph is sealed.")
        self.steps[spec.id] = Step(spec=spec)
        return True

    def seal(self) -> bool:
        if self.sealed:
            return False
        if not self.steps:
            raise WorkflowGate("Define at least one step before sealing.")
        graph = {key: step.spec.requires for key, step in self.steps.items()}
        graph.update({key: gate.requires for key, gate in self.gates.items()})
        for key, deps in graph.items():
            missing = set(deps).difference(graph)
            if missing:
                raise WorkflowGate(f"Step {key} has missing prerequisites: {sorted(missing)}.")
        try:
            tuple(TopologicalSorter(graph).static_order())
        except CycleError as error:
            raise WorkflowGate(f"Dependency cycle: {error.args[1]}.") from error
        self._check_bindings()
        if missing_inputs := self._missing_inputs(list(self.steps)):
            raise WorkflowGate(
                "Some inputs are produced by no earlier step: "
                + "; ".join(f"{k} needs {v}" for k, v in missing_inputs.items())
                + ".",
                {"missing_inputs": missing_inputs},
            )
        open_decisions = list(self.open_decisions())
        if open_decisions and not self.hitl:
            raise WorkflowGate(
                f"Decisions {open_decisions} need a person. Create the plan with --hitl, "
                "or give each a resolve rule or `by: agent` in the workflow.",
                {"decisions": open_decisions},
            )
        self.sealed = True
        self.settle()
        return True

    def open_decisions(self) -> tuple[str, ...]:
        """Keys of decisions with no resolution, no rule and no agent: a person must decide."""
        return tuple(
            k
            for k, g in self.gates.items()
            if g.kind == "decision" and g.resolution is None and g.decider != "agent"
        )

    def set_hitl(self, hitl: bool) -> bool:
        """Switch the human-in-the-loop setting of a task nothing has happened on.

        Turning it off settles approvals that now pass on evidence; turning it on reopens
        approvals that passed without a person and were not decided by a rule.

        Returns:
            False when the setting already had this value.

        Raises:
            TaskStarted: If anything was claimed, delivered or decided on the task.
            WorkflowGate: If turning it off leaves a decision nobody can settle.
        """
        if self.hitl == hitl:
            return False
        self.ensure_unstarted()
        if not hitl and (open_decisions := self.open_decisions()):
            raise WorkflowGate(
                f"Decisions {list(open_decisions)} need a person.",
                {"decisions": list(open_decisions)},
            )
        self.hitl = hitl
        if not hitl:
            self.settle()
        else:
            for gate in self.gates.values():
                if (
                    gate.kind == "approval"
                    and gate.resolution is not None
                    and gate.decider != "rule"
                ):
                    gate.resolution = None
                    gate.reason = None
        return True

    def _check_bindings(self) -> None:
        """Every binding names an upstream step that declares the output; so does every export."""
        bad_bindings: dict[str, list[str]] = {}
        for key, step in self.steps.items():
            bindings = step.spec.bindings
            if bindings is None:
                continue
            upstream = self.ancestors(key)
            bad = [
                name
                for name, b in bindings.items()
                if name not in step.spec.inputs
                or b.step not in self.steps
                or b.step not in upstream
                or b.output not in self.steps[b.step].spec.outputs
            ]
            if bad:
                bad_bindings[key] = bad
        bad_exports = [
            name
            for name, bs in (self.exports or {}).items()
            if any(
                b.step not in self.steps or b.output not in self.steps[b.step].spec.outputs
                for b in bs
            )
        ]
        if bad_bindings or bad_exports:
            metadata: dict[str, object] = {}
            if bad_bindings:
                metadata["bad_bindings"] = bad_bindings
            if bad_exports:
                metadata["bad_exports"] = bad_exports
            raise WorkflowGate(
                "Some bindings name a step that is not an upstream producer: "
                f"{bad_bindings or bad_exports}.",
                metadata,
            )

    @property
    def finished(self) -> bool:
        return self.next_step == "review"

    @property
    def composed(self) -> bool:
        return bool(self.workflow and self.workflow.instances)

    def _is_verify(self, key: str) -> bool:
        spec = self.steps[key].spec
        return spec.step_definition_id == "verify" or (self.composed and spec.profile == "verify")

    def verified_in(self, path: str) -> bool:
        """A step under the instance path ran a `verify` step definition (or profile, when composed)."""
        return any(self.status(k) == "completed" and self._is_verify(k) for k in self.scope(path))

    @property
    def verified(self) -> bool:
        """A step running a workflow `verify` step definition completed, with evidence for every check."""
        return self.verified_in("")

    def _origin(self, key: str) -> str:
        while (t := self.steps.get(key)) is not None and t.spec.split_from:
            key = t.spec.split_from
        return key

    def instance_path(self, key: str) -> str:
        """The path of the instance a node belongs to; '' for a top-level node."""
        return self._origin(key).rpartition(".")[0]

    def instance_of(self, key: str) -> str | None:
        """The "id@version" of the nested instance a node belongs to; None at the top."""
        path = self.instance_path(key)
        return self.workflow.instances.get(path) if self.workflow and path else None

    def scope(self, path: str) -> tuple[str, ...]:
        """Step IDs under the instance path ('' = all); a split child counts under its origin."""
        return tuple(
            k
            for k in self.steps
            if path == "" or (p := self.instance_path(k)) == path or p.startswith(path + ".")
        )

    def finished_in(self, path: str) -> bool:
        return all(self.status(k) in {"completed", "skipped"} for k in self.scope(path))

    def failed_attempts_in(self, path: str) -> int:
        return sum(a.failure is not None for k in self.scope(path) for a in self.steps[k].attempts)

    @property
    def failed_attempts(self) -> int:
        return sum(a.failure is not None for t in self.steps.values() for a in t.attempts)

    def settle(self) -> bool:
        """Without a human in the loop, pass every approval whose prerequisites are done.

        Each prerequisite step only completes with evidence for every one of its done-when
        checks, so an approval passes exactly when the work before it is proven.
        """
        if self.hitl or not self.sealed:
            return False
        changed = False
        progress = True
        while progress:
            progress = False
            for key, gate in self.gates.items():
                if (
                    gate.kind == "approval"
                    and gate.resolution is None
                    and key not in self.skipped
                    and not self._unfinished(gate.requires)
                ):
                    gate.resolution = "approved"
                    changed = progress = True
        return changed

    @property
    def skipped(self) -> frozenset[str]:
        """Nodes whose every incoming edge sits on a branch that was not chosen."""
        graph = {key: step.spec.requires for key, step in self.steps.items()}
        graph.update({key: gate.requires for key, gate in self.gates.items()})
        skipped: set[str] = set()
        try:
            order = tuple(TopologicalSorter(graph).static_order())
        except CycleError:
            return frozenset()  # an unsealed draft; seal() reports the cycle
        for key in order:
            deps = graph.get(key, ())
            if deps and all(
                dep in skipped or (dep in self.gates and self.gates[dep].drops(key)) for dep in deps
            ):
                skipped.add(key)
        return frozenset(skipped)

    def status(self, key: str) -> str:
        if key in self.skipped:
            return "skipped"
        step = self.steps[key]
        if step.children:
            return "completed" if self._delivered(key) is not None else "split"
        return step.status

    def _unfinished(self, requires: tuple[str, ...]) -> tuple[str, ...]:
        skipped = self.skipped
        return tuple(dep for dep in requires if dep not in skipped and not self._done(dep))

    def _done(self, key: str) -> bool:
        # A gate is passed only once it is resolved and everything before it is done: a
        # decision settled up front by a workflow rule must not let its branch jump ahead.
        if key in self.gates:
            gate = self.gates[key]
            return gate.resolution is not None and not self._unfinished(gate.requires)
        return key in self.steps and self._delivered(key) is not None

    def _delivered(self, key: str) -> dict[str, str] | None:
        """A step's outputs; a split step delivers once every child has, their outputs merged."""
        step = self.steps[key]
        if not step.children:
            return step.delivered
        merged: dict[str, str] = {}
        for child in step.children:
            outputs = self._delivered(child)
            if outputs is None:
                return None
            merged.update(outputs)
        return merged

    def _order(self) -> list[str]:
        """Every node in dependency order, ties broken by the order nodes were added."""
        graph = {key: self._requires(key) for key in [*self.steps, *self.gates]}
        index = {key: i for i, key in enumerate(graph)}
        waiting = {key: {d for d in deps if d in graph} for key, deps in graph.items()}
        order: list[str] = []
        while ready := sorted(
            (k for k, deps in waiting.items() if not deps), key=index.__getitem__
        ):
            key = ready[0]
            order.append(key)
            del waiting[key]
            for deps in waiting.values():
                deps.discard(key)
        return order + sorted(waiting, key=index.__getitem__)  # a cycle; seal() reports it

    def order(self) -> list[str]:
        """Every node in dependency order."""
        return self._order()

    def ancestors(self, key: str) -> frozenset[str]:
        """Every node that must be done before this one."""
        return frozenset(self._ancestors(key))

    def conditional(self, key: str) -> bool:
        """True when the node is skipped, or has an unresolved decision gate among its
        ancestors, so it may never run."""
        return key in self.skipped or any(
            (gate := self.gates.get(node)) is not None
            and gate.kind == "decision"
            and gate.resolution is None
            for node in self._ancestors(key)
        )

    def producers(self, output: str) -> tuple[str, ...]:
        """Workflow-defined steps (split_from is None) that declare `output`, in step order.

        With exports, the producers behind that global name.
        """
        if self.exports is not None:
            return tuple(b.step for b in self.exports.get(output, ()))
        return tuple(
            key
            for key, step in self.steps.items()
            if step.spec.split_from is None and output in step.spec.outputs
        )

    def exported_name(self, output: str) -> str:
        """The producing step's own name for a global name; `output` itself without exports."""
        if self.exports is None or not (found := self.exports.get(output)):
            return output
        return found[0].output

    def importers(self, name: str) -> tuple[str, ...]:
        """Leaf steps (no children) that need imported input `name`.

        A step needs it when `name` is in its inputs, or in the inputs of any step in
        its `split_from` chain, and no in-task ancestor of the step produces `name`.
        """
        found: list[str] = []
        for key, step in self.steps.items():
            if step.children or not self._takes(key, name):
                continue
            bindings = step.spec.bindings
            if bindings is not None:
                if name != "request" and name not in bindings:
                    found.append(key)
                continue
            if any(
                node in self.steps and name in self.steps[node].spec.outputs
                for node in self._ancestors(key)
            ):
                continue
            found.append(key)
        return tuple(found)

    def _takes(self, key: str, name: str) -> bool:
        seen: set[str] = set()
        node: str | None = key
        while node is not None and node in self.steps and node not in seen:
            seen.add(node)
            spec = self.steps[node].spec
            if spec.step_definition is not None and name in spec.inputs:
                return True
            node = spec.split_from
        return False

    def delivery(self, key: str) -> dict[str, str] | None:
        """Outputs a step delivered (children merged for a split parent); None until then."""
        self.step(key)
        return self._delivered(key)

    def _ancestors(self, key: str) -> set[str]:
        seen: set[str] = set()
        frontier = list(self._requires(key))
        while frontier:
            node = frontier.pop()
            if node not in seen:
                seen.add(node)
                frontier.extend(self._requires(node))
        return seen

    def _separate_writers(self, key: str, *, shares_worktree: bool) -> tuple[str, ...]:
        """Running steps that write the same paths in another worktree, where no lock reaches."""
        writes = self.steps[key].spec.writes
        return tuple(
            other
            for other, step in self.steps.items()
            if other != key
            and step.status == "claimed"
            and (attempt := step.current) is not None
            and not (shares_worktree and attempt.shares_worktree)
            and conflicts(writes, step.spec.writes)
        )

    @property
    def locks(self) -> tuple[LockHolder, ...]:
        """Every lock in force: those of the attempts still running in the task's worktree."""
        return tuple(
            LockHolder(path=path, step=key, assignment=attempt.assignment)
            for key, step in self.steps.items()
            if step.status == "claimed" and (attempt := step.current) is not None
            for path in attempt.locks
        )

    def lock(self, key: str, assignment: str, paths: tuple[str, ...], *, waiting: bool) -> bool:
        """Give a running step every path it asks for, or none.

        A step that holds files may wait only for the commit lock, and whoever holds that one
        waits for nothing, so no two steps can wait for each other.

        Raises:
            InvalidLockPath: If a path is not inside the repository.
            WorkflowGate: If the attempt is not running, or a path is outside the step's `writes`.
            LockWaitRefused: If the paths are taken and the step would wait while it holds locks.
            PathsLocked: If another step holds one of the paths.
        """
        attempt = self._running(key, assignment)
        wanted = tuple(dict.fromkeys(lock_path(p) for p in paths))
        if not wanted:
            raise WorkflowGate("Name at least one path to lock.")
        if COMMIT_LOCK in wanted and len(wanted) > 1:
            raise WorkflowGate(f"Lock {COMMIT_LOCK} on its own, after the files are edited.")
        writes = self.steps[key].spec.writes
        files = [p for p in wanted if p != COMMIT_LOCK]
        if writes and (out := [p for p in files if not any(within(p, w) for w in writes)]):
            raise WorkflowGate(f"Step {key!r} may only change {list(writes)}, not {out}.")
        fresh = tuple(p for p in wanted if p not in attempt.locks)
        if not fresh:
            return False
        if attempt.shares_worktree:
            others = tuple(h for h in self.locks if h.step != key)
            if held := clashing(fresh, others):
                if waiting and attempt.locks and (files or COMMIT_LOCK in attempt.locks):
                    raise LockWaitRefused(attempt.locks)
                raise PathsLocked(
                    [{"path": h.path, "step": h.step, "assignment": h.assignment} for h in held]
                )
        attempt.locks = (*attempt.locks, *fresh)
        return True

    def unlock(self, key: str, assignment: str, paths: tuple[str, ...]) -> bool:
        """Release the named locks of a running step, or all of them when none is named."""
        attempt = self._running(key, assignment)
        released = {lock_path(p) for p in paths}
        kept = tuple(p for p in attempt.locks if released and p not in released)
        if kept == attempt.locks:
            return False
        attempt.locks = kept
        return True

    def _running(self, key: str, assignment: str) -> Attempt:
        attempt = self.step(key).assigned(assignment)
        if self.steps[key].status != "claimed":
            raise WorkflowGate(f"Step {key!r} is not running, so it holds no locks.")
        return attempt

    def blockers(self, key: str) -> tuple[str, ...]:
        if key in self.skipped:
            return ()
        step = self.steps[key]
        if step.children:
            return tuple(c for c in step.children if not self._done(c))
        return self._unfinished(step.spec.requires)

    @property
    def waiting(self) -> tuple[str, ...]:
        """Open gates whose prerequisites are done: they wait for a resolution."""
        skipped = self.skipped
        return tuple(
            key
            for key, gate in self.gates.items()
            if self.sealed
            and gate.resolution is None
            and key not in skipped
            and not self._unfinished(gate.requires)
        )

    @property
    def ready(self) -> tuple[str, ...]:
        skipped = self.skipped
        return tuple(
            key
            for key in self.steps
            if self.sealed
            and key not in skipped
            and not self.steps[key].children
            and self.steps[key].status == "pending"
            and not self.blockers(key)
        )

    def _missing_inputs(self, keys: list[str]) -> dict[str, list[str]]:
        """Step inputs that no ancestor produces; `request` always comes from the task."""
        missing: dict[str, list[str]] = {}
        for key in keys:
            spec = self.steps[key].spec
            if spec.step_definition is None:
                continue
            produced = {"request", *self.imports}
            if spec.bindings is not None:
                produced.update(spec.bindings)
            else:
                for node in self._ancestors(key):
                    if node in self.steps:
                        produced.update(self.steps[node].spec.outputs)
            if absent := [name for name in spec.inputs if name not in produced]:
                missing[key] = absent
        return missing

    def split(self, key: str, specs: list[StepSpec], reason: str) -> bool:
        """Divide a pending step into child steps that may run in parallel.

        Children start after the parent's prerequisites, may order themselves among each
        other, and must together produce every output and cover every done-when check of the
        parent. Siblings that write the same paths lock each file while they change it.
        """
        require_text(reason, "Split reason")
        step = self.step(key)
        if step.children:
            same = [self.steps[c].spec for c in step.children if c in self.steps]
            if step.split_reason == reason and same == self._children(step.spec, specs):
                return False
            raise WorkflowGate(f"Step {key!r} is already split into {list(step.children)}.")
        if key in self.skipped or step.status != "pending":
            raise WorkflowGate(f"Only a pending step can be split; {key!r} is {self.status(key)}.")
        if not specs:
            raise WorkflowGate("A split needs at least one child step.")
        ids = [d.id for d in specs]
        if taken := sorted({i for i in ids if i in self.steps or i in self.gates}):
            raise WorkflowGate(f"Child IDs {taken} are already used in this task.")
        if len(set(ids)) != len(ids):
            raise WorkflowGate("Child step IDs must be unique.")
        parent = step.spec
        problems: list[str] = []
        for d in specs:
            d.validate()
            if outside := [r for r in d.requires if r not in ids]:
                problems.append(f"{d.id} requires {outside}, which are not siblings")
            if parent.writes and (
                escaped := [w for w in d.writes if not any(within(w, p) for p in parent.writes)]
            ):
                problems.append(f"{d.id} writes {escaped} outside {list(parent.writes)}")
        for label, wanted, given in (
            ("outputs", parent.outputs, {o for d in specs for o in d.outputs}),
            ("done-when checks", parent.criteria, {c for d in specs for c in d.criteria}),
        ):
            if uncovered := [w for w in wanted if w not in given]:
                problems.append(f"no child covers the parent's {label} {uncovered}")
        try:
            tuple(TopologicalSorter({d.id: d.requires for d in specs}).static_order())
        except CycleError as error:
            problems.append(f"children form a cycle: {error.args[1]}")
        if problems:
            raise WorkflowGate("Cannot split " + key + ": " + "; ".join(problems) + ".")
        children = self._children(parent, specs)
        for child in children:
            self.steps[child.id] = Step(
                spec=child, worker=None if child.worker != parent.worker else step.worker
            )
        step.children = tuple(ids)
        step.split_reason = reason
        missing = self._missing_inputs(ids)
        if missing:
            for child_id in ids:
                del self.steps[child_id]
            step.children, step.split_reason = (), None
            details = [f"{k} needs {v}, which no earlier step produces" for k, v in missing.items()]
            raise WorkflowGate(
                f"Cannot split {key}: " + "; ".join(details) + ".", {"missing_inputs": missing}
            )
        return True

    def _children(self, parent: StepSpec, specs: list[StepSpec]) -> list[StepSpec]:
        """The stored form of every child of a split: the single place children are built."""
        siblings = {d.id: d for d in specs}
        return [self._child(parent, d, siblings) for d in specs]

    def _child(
        self,
        parent: StepSpec,
        child: StepSpec,
        siblings: Mapping[str, StepSpec],
    ) -> StepSpec:
        """One child: today's `replace(...)` field rules, with `bindings` from the layers."""
        requires = (*parent.requires, *child.requires)
        step_definition = child.step_definition or parent.step_definition
        bindings: dict[str, Binding] | None = None
        if child.bindings is not None or parent.bindings is not None:
            bindings = dict(child.bindings or {})
            for name, binding in (parent.bindings or {}).items():
                bindings.setdefault(name, binding)
            if step_definition is not None:
                bindings.update(self._derive_bindings(requires, child.inputs, bindings, siblings))
        return replace(
            child,
            requires=requires,
            step_definition=step_definition,
            params=child.params or dict(parent.params),
            bindings=bindings,
            reads_forbidden=tuple(dict.fromkeys((*parent.reads_forbidden, *child.reads_forbidden))),
            skills=child.skills or parent.skills,
            agents=child.agents or parent.agents,
            tools=child.tools or parent.tools,
            optional=child.optional or parent.optional,
            worker=child.worker or parent.worker,
            role=child.role or parent.role,
            variant=child.variant or parent.variant,
            split_from=parent.id,
        )

    def _derive_bindings(
        self,
        requires: tuple[str, ...],
        inputs: tuple[str, ...],
        bound: Mapping[str, Binding],
        siblings: Mapping[str, StepSpec],
    ) -> dict[str, Binding]:
        """Bindings for the declared inputs that `bound` leaves open; only the new entries."""
        order = self._required_order(requires, siblings)
        found: dict[str, Binding] = {}
        for name in inputs:
            if name == "request" or name in bound:
                continue
            for node in order:
                if node in siblings:
                    outputs = siblings[node].outputs
                elif node in self.steps:
                    outputs = self.steps[node].spec.outputs
                else:
                    continue
                if name in outputs:
                    found[name] = Binding(step=node, output=name)
                    break
        return found

    def _required_order(
        self, requires: tuple[str, ...], siblings: Mapping[str, StepSpec]
    ) -> list[str]:
        """Required step ids, nearest first (breadth first), each once."""
        order: list[str] = []
        frontier = list(requires)
        while frontier:
            following: list[str] = []
            for node in frontier:
                if node in order:
                    continue
                order.append(node)
                if node in siblings:
                    following.extend(siblings[node].requires)
                elif node in self.gates:
                    frontier.extend(self.gates[node].requires)
            frontier = following
        return order

    def brief_inputs(self, key: str) -> dict[str, dict[str, str]]:
        if not self.sealed:
            raise WorkflowGate("Seal the step graph before exporting a brief.")
        if key not in self.steps:
            raise WorkflowGate(f"Unknown step {key!r}.")
        blocked = self.blockers(key)
        if blocked:
            raise WorkflowGate(f"Step {key!r} is waiting on {list(blocked)}.")
        return {
            dep: dict(delivered)
            for dep in self.steps[key].spec.requires
            if dep in self.steps and (delivered := self._delivered(dep)) is not None
        }

    def decision_inputs(self, key: str) -> dict[str, dict[str, str]]:
        """What the steps before a decision delivered, through any gates in between."""
        if not self.sealed:
            raise WorkflowGate("Seal the step graph before exporting a brief.")
        gate = self.gates.get(key)
        if gate is None or gate.kind != "decision":
            raise WorkflowGate(f"{key!r} is not a decision of task {self.id!r}.")
        if key in self.skipped:
            raise WorkflowGate(f"Decision {key!r} lies on a branch that was not chosen.")
        if waiting := self._unfinished(gate.requires):
            raise WorkflowGate(f"Decision {key!r} is waiting on {list(waiting)}.")
        found: dict[str, dict[str, str]] = {}
        frontier = list(gate.requires)
        seen: set[str] = set()
        while frontier:
            dep = frontier.pop(0)
            if dep in seen:
                continue
            seen.add(dep)
            if dep in self.gates:
                frontier.extend(self.gates[dep].requires)
            elif dep in self.steps and (delivered := self._delivered(dep)) is not None:
                found[dep] = dict(delivered)
        return found

    def _requires(self, key: str) -> tuple[str, ...]:
        if key in self.steps:
            return self.steps[key].spec.requires
        return self.gates[key].requires if key in self.gates else ()

    def artifacts(self, key: str) -> dict[str, str]:
        """Each input a step declares, from the nearest upstream step that produced it.

        `request` falls back to the task's request when no upstream step produced one.
        """
        spec = self.step(key).spec
        if spec.step_definition is None:
            return {}
        if spec.bindings is not None:
            return self._bound(spec)
        order: list[str] = []
        frontier = list(spec.requires)
        while frontier:  # breadth first: nearer ancestors win
            following: list[str] = []
            for node in frontier:
                if node not in order:
                    order.append(node)
                    following.extend(self._requires(node))
            frontier = following
        found: dict[str, str] = {}
        for name in spec.inputs:
            for node in order:
                delivered = self._delivered(node) if node in self.steps else None
                if delivered and name in delivered:
                    found[name] = delivered[name]
                    break
            else:
                if name == "request":
                    found[name] = self.request
        return found

    def _bound(self, spec: StepSpec) -> dict[str, str]:
        """Each input read through its binding; nothing is searched upstream."""
        found: dict[str, str] = {}
        bindings = spec.bindings or {}
        for name in spec.inputs:
            if (b := bindings.get(name)) is not None:
                delivered = self._delivered(b.step) if b.step in self.steps else None
                if delivered and b.output in delivered:
                    found[name] = delivered[b.output]
            elif name == "request":
                found[name] = self.request
        return found

    def compile(
        self,
        specs: list[StepSpec],
        gates: dict[str, Gate],
        imports: tuple[str, ...] = (),
        exports: dict[str, tuple[Binding, ...]] | None = None,
    ) -> bool:
        """Store a whole harness and seal it; the same harness again changes nothing."""
        wanted = tuple(sorted(set(imports)))
        if self.sealed:
            same = {d.id: d for d in specs} == {k: t.spec for k, t in self.steps.items()}
            if (
                same
                and wanted == self.imports
                and exports == self.exports
                and self.gates.keys() == gates.keys()
                and all(self.gates[k].same_shape(g) for k, g in gates.items())
            ):
                return False
            raise WorkflowGate("The step graph is sealed with a different harness.")
        self.imports = wanted
        self.exports = exports
        for spec in specs:
            self.put(spec)
        self.gates = gates
        return self.seal()

    def resolve(self, key: str, branch: str, reason: str | None = None) -> bool:
        if not self.sealed:
            raise WorkflowGate("Seal the step graph before resolving decisions.")
        if key not in self.gates:
            raise WorkflowGate(f"Unknown decision or approval {key!r}.")
        if key in self.skipped:
            raise WorkflowGate(f"Node {key!r} lies on a branch that was not chosen.")
        if self.gates[key].kind == "approval" and not self.hitl:
            raise WorkflowGate(
                f"Approval {key!r} passes on evidence in a task without a human in the loop."
            )
        gate = self.gates[key]
        waiting = self._unfinished(gate.requires)
        if waiting and gate.resolution is None and gate.looped == branch:
            return False  # the same loop again: its nodes are already running once more
        if waiting:
            raise WorkflowGate(f"Node {key!r} is waiting on {list(waiting)}.")
        if branch in gate.loops:
            return self._loop(key, branch, reason)
        changed = gate.resolve(branch, reason)
        self.settle()
        return changed

    def _loop(self, key: str, branch: str, reason: str | None) -> bool:
        """Take a branch back to earlier nodes: they and everything after them run again."""
        gate = self.gates[key]
        if gate.rounds >= gate.max_loops:
            others = [o for o in gate.options if o not in gate.loops]
            raise WorkflowGate(
                f"{key!r} already looped back {gate.rounds} times, its limit; choose "
                f"{others} or fix the work by hand.",
                {"options": others, "rounds": gate.rounds},
            )
        gate.resolve(branch, reason)
        self._reopen(key, gate.loops[branch])
        gate.resolution = None
        gate.rounds += 1
        gate.looped = branch
        self.settle()
        return True

    def _reopen(self, key: str, targets: tuple[str, ...]) -> None:
        """Make the loop targets and every node after them pending again."""
        successors: dict[str, set[str]] = {}
        for node in [*self.steps, *self.gates]:
            for dep in self._requires(node):
                successors.setdefault(dep, set()).add(node)
        seen: set[str] = set()
        frontier = list(targets)
        while frontier:
            node = frontier.pop()
            if node in seen:
                continue
            seen.add(node)
            frontier.extend(successors.get(node, ()))
            if node in self.steps:
                frontier.extend(self.steps[node].children)
        for node in seen:
            if node in self.steps:
                if self.steps[node].current is not None:  # only work that ran runs again
                    self.steps[node].generation += 1
            elif node != key and self.gates[node].decider != "rule":
                self.gates[node].resolution = None
                self.gates[node].reason = None

    def step(self, key: str) -> Step:
        if key not in self.steps:
            raise WorkflowGate(f"Unknown step {key!r}.")
        return self.steps[key]

    def claim(self, key: str, assignment: str, worker: str) -> bool:
        require_text(assignment, "Assignment")
        require_text(worker, "Worker")
        step = self.step(key)
        attempt = step.current
        if attempt and attempt.assignment == assignment and attempt.worker == worker:
            return False
        if key not in self.ready:
            raise WorkflowGate(f"Step {key!r} is not ready to claim.")
        if any(previous.assignment == assignment for previous in step.attempts):
            raise WorkflowGate("Use a new assignment ID for each attempt.")
        step.attempts.append(
            Attempt(assignment=assignment, worker=worker, generation=step.generation)
        )
        return True

    def complete(self, key: str, assignment: str, evidence: Evidence) -> bool:
        step = self.step(key)
        attempt = step.assigned(assignment)
        if attempt.evidence == evidence:
            return False
        if step.status != "claimed":
            raise WorkflowGate(f"Step {key!r} is already settled.")
        for label, supplied, required in (
            ("output", evidence.outputs, step.spec.outputs),
            ("criterion", evidence.criteria, step.spec.criteria),
            ("GUI check", evidence.gui, step.spec.gui_checks),
        ):
            if set(supplied) != set(required):
                missing = [name for name in required if name not in supplied]
                unexpected = sorted(set(supplied) - set(required))
                raise WorkflowGate(
                    f"Expected {label} evidence for {list(required)}; "
                    f"missing {missing}, unexpected {unexpected}.",
                    {"missing": missing, "unexpected": unexpected},
                )
        for section in (evidence.outputs, evidence.criteria, evidence.gui):
            for value in section.values():
                require_text(value, "Evidence")
        attempt.evidence = evidence
        attempt.locks = ()
        self.settle()
        return True

    def fail(self, key: str, assignment: str, reason: str) -> bool:
        require_text(reason, "Failure reason")
        step = self.step(key)
        attempt = step.assigned(assignment)
        if attempt.failure == reason:
            return False
        if step.status != "claimed":
            raise WorkflowGate("Only an active assignment can report a failure.")
        attempt.failure = reason
        attempt.locks = ()
        return True

    def retry(self, key: str, assignment: str) -> bool:
        step = self.step(key)
        if (
            step.status == "pending"
            and step.attempts
            and step.attempts[-1].assignment == assignment
            and step.attempts[-1].failure
        ):
            return False
        step.assigned(assignment)
        if step.status != "failed":
            raise WorkflowGate("Only a failed attempt can be retried.")
        step.generation += 1
        return True

    def release(self, key: str, assignment: str, *, force: bool = False) -> bool:
        """Cancel a claim, so that the step can be claimed again under a new assignment ID.

        Args:
            key: The claimed step.
            assignment: The assignment that holds it.
            force: Whether the caller made sure that its Orca worker no longer runs.

        Raises:
            WorkflowGate: If the assignment does not hold the step or is already settled.
            WorkerNotStopped: If it was given to an Orca worker and `force` is false.
        """
        step = self.step(key)
        last = step.attempts[-1] if step.attempts else None
        if step.current is None and last and last.assignment == assignment and last.cancelled:
            return False
        attempt = step.assigned(assignment)
        if step.status != "claimed":
            raise WorkflowGate(f"Step {key!r} is already settled, so there is no claim to cancel.")
        if attempt.dispatch is not None and not force:
            raise WorkerNotStopped(key, assignment, attempt.dispatch.dispatch_id)
        attempt.cancelled = True
        attempt.locks = ()
        step.generation += 1
        return True

    def reserve_dispatch(self, key: str, assignment: str, intent: Dispatch) -> bool:
        if intent.placement.needs_repo and intent.repo is None:
            raise MissingOrcaRepo(key)
        shares = intent.placement is WorkerPlacement.CURRENT
        if (current := self.step(key).current) is None or current.assignment != assignment:
            if busy := self._separate_writers(key, shares_worktree=shares):
                raise WorkflowGate(
                    f"Step {key!r} writes the same paths as {list(busy)}, running in another "
                    "worktree. Dispatch both with --placement current, or wait.",
                    {"waiting_for": list(busy)},
                )
        fresh = self.claim(key, assignment, intent.agent)
        attempt = self.step(key).assigned(assignment)
        if fresh:
            attempt.dispatch = intent
            return True
        old = attempt.dispatch
        if not old or _dispatch_terms(old) != _dispatch_terms(intent):
            raise DispatchConflict("Assignment already exists with different placement.")
        if not _same_model(old, intent):
            raise DispatchConflict(
                f"Assignment already exists with model {old.model!r}, not {intent.model!r}."
            )
        return False

    def attach_dispatch(
        self, key: str, assignment: str, remote_task: str, dispatch_id: str, workspace: str
    ) -> bool:
        placement = self.step(key).assigned(assignment).dispatch
        if placement is None:
            raise WorkflowGate("Assignment has no Orca dispatch intent.")
        ids = (remote_task, dispatch_id, workspace)
        previous = placement.remote_task, placement.dispatch_id, placement.workspace
        if ids == previous:
            return False
        if placement.dispatch_id:
            raise WorkflowGate(
                "Conflicting Orca receipt. Inspect the assignment before proceeding."
            )
        placement.remote_task, placement.dispatch_id, placement.workspace = ids
        return True


def _same_model(old: Dispatch, intent: Dispatch) -> bool:
    """Whether a replayed reservation asks for the model the saved dispatch recorded.

    True when `old.model is None` (a record saved before this change) or both ids are equal.
    """
    return old.model is None or old.model == intent.model


def _dispatch_terms(dispatch: Dispatch) -> tuple[str | None, ...]:
    """The terms two dispatches of one assignment must share to be the same dispatch."""
    return (
        dispatch.run,
        dispatch.placement,
        dispatch.repo,
        dispatch.agent,
        dispatch.base,
        dispatch.effort,
    )
