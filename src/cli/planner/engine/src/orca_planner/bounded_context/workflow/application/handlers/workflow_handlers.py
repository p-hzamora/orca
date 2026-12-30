"""Use cases for workflows: decision diagrams whose nodes pin step versions."""

from collections.abc import Callable, Collection, Mapping
from dataclasses import dataclass, replace
from functools import partial

from orca_planner.bounded_context.workflow.application.dtos.step_dto import (
    DeletedDto,
    DeletePreviewDto,
    StepEntryDto,
    WorkerDto,
    WorkflowUseDto,
)
from orca_planner.bounded_context.workflow.application.dtos.workflow_dto import (
    BundleDto,
    EdgeDto,
    RecordsDto,
    RunStatsDto,
    WorkflowDto,
    WorkflowEntryDto,
    WorkflowNodeDto,
    WorkflowParamDto,
)
from orca_planner.bounded_context.workflow.application.handlers.step_handlers import (
    EditStep,
    StepService,
    targets,
)
from orca_planner.bounded_context.workflow.application.mappers.incomplete_step_mappers import (
    to_incomplete_step_dto,
)
from orca_planner.bounded_context.workflow.application.ports.i_step_store import IVersionedStore
from orca_planner.bounded_context.workflow.application.ports.i_workflow_store import (
    IBundleCodec,
    IRunLog,
    IWorkflowCodec,
    IWorkflowStore,
    IWorkflowUsage,
)
from orca_planner.bounded_context.workflow.domain.entities.run import RunRecord
from orca_planner.bounded_context.workflow.domain.entities.step import (
    RoleRef,
    Step,
    StepRef,
    next_version,
)
from orca_planner.bounded_context.workflow.domain.entities.workflow import (
    Problem,
    Workflow,
    candidate_variants,
)
from orca_planner.bounded_context.workflow.domain.services import composition, drawing
from orca_planner.bounded_context.workflow.domain.services.composition import Instance
from orca_planner.bounded_context.workflow.domain.services.roles import RoleLookup, RoleMiss
from orca_planner.exceptions.base import PlannerError
from orca_planner.exceptions.workflow_errors import (
    BreaksWorkflows,
    BundleConflict,
    InvalidWorkflow,
    ItemInUse,
    PromotionRefused,
    UnknownStep,
    UnknownWorkflow,
    WorkflowExists,
)
from orca_planner.shared import mermaid_draw


def render_mermaid(
    workflow: Workflow, tree: Instance | None = None, expand: Collection[str] = ()
) -> str:
    """The diagram with every node labelled by the step version it runs.

    A workflow node is drawn collapsed unless its path is in `expand` ("all" opens every one).
    """
    drawn = drawing.draw_workflow(workflow, tree)
    return mermaid_draw.render(drawn, mermaid_draw.normalize_expand(expand, drawn))


def _runs(ref: StepRef, instance: Instance) -> bool:
    return any(step.ref == ref for step in instance.steps.values())


def _message(workflow: Workflow, problems: list[Problem], where: str = "") -> InvalidWorkflow:
    errors = [{"node": node, "line": None, "message": m} for node, m in problems]
    text = "; ".join(f"{node + ': ' if node else ''}{m}" for node, m in problems)
    return InvalidWorkflow(
        f"Workflow {workflow.id!r}{where} is invalid: {text}", {"errors": errors}
    )


@dataclass(frozen=True)
class CreateWorkflow:
    text: str
    layer: str = "project"
    workflow_id: str | None = None


@dataclass(frozen=True)
class EditWorkflow:
    """Change a workflow in place: its latest version, or the one `version` names.

    `new_version` keeps the version, and the steps only it uses, as they are.
    """

    workflow_id: str
    text: str
    layer: str = "project"
    version: int | None = None
    new_version: bool = False


@dataclass(frozen=True)
class DeleteWorkflow:
    """Delete one version, or with `version` None every version, from one layer."""

    workflow_id: str
    version: int | None = None
    layer: str = "project"
    force: bool = False


@dataclass
class WorkflowService:
    store: IWorkflowStore
    codec: IWorkflowCodec
    steps: StepService
    usage: IWorkflowUsage
    runs: IRunLog
    bundles: IBundleCodec

    def _lookup(self, ref: StepRef) -> Step | None:
        try:
            return self.steps.resolve(ref)[0]
        except UnknownStep:
            return None

    def _workflow_lookup(
        self, ref: StepRef, extra: Mapping[tuple[str, int], Workflow] | None = None
    ) -> Workflow | None:
        if ref.version is not None and extra and (ref.id, ref.version) in extra:
            return extra[(ref.id, ref.version)]
        try:
            return self.resolve(ref.id, ref.version)[0]
        except UnknownWorkflow:
            return None

    def _tree(self, workflow: Workflow) -> Instance:
        return composition.compose(
            workflow, self._workflow_lookup, self._lookup, roles=self.steps.role_lookup()
        ).tree

    def _problems(
        self,
        workflow: Workflow,
        flows: Callable[[StepRef], Workflow | None],
        steps: Callable[[StepRef], Step | None],
        roles: RoleLookup | None = None,
    ) -> list[Problem]:
        """The workflow's own problems, then the composition's, each reported once."""
        roles = roles or self.steps.role_lookup()
        own = workflow.problems(steps, flows, roles=roles)
        composed = composition.compose(workflow, flows, steps, roles=roles).problems
        return list(dict.fromkeys([*own, *composed]))

    def check(
        self,
        workflow: Workflow,
        extra: Mapping[tuple[str, int], Workflow] | None = None,
        steps: Mapping[tuple[str, int], Step] | None = None,
    ) -> None:
        def flows(ref: StepRef) -> Workflow | None:
            return self._workflow_lookup(ref, extra)

        if problems := self._problems(workflow, flows, self._step_lookup(steps)):
            raise _message(workflow, problems)

    def _step_lookup(
        self, extra: Mapping[tuple[str, int], Step] | None = None
    ) -> Callable[[StepRef], Step | None]:
        """Steps by reference, `extra` first; each file is read once."""
        read: dict[StepRef, Step | None] = {}

        def lookup(ref: StepRef) -> Step | None:
            if extra and ref.version is not None and (ref.id, ref.version) in extra:
                return extra[(ref.id, ref.version)]
            if ref not in read:
                read[ref] = self._lookup(ref)
            return read[ref]

        return lookup

    def _refuse_breaking(
        self,
        item: str,
        steps: Mapping[tuple[str, int], Step] | None = None,
        flows: Mapping[tuple[str, int], Workflow] | None = None,
    ) -> None:
        """Refuse an overwrite that gives another workflow a problem it does not have now.

        Only the latest version of each workflow counts: an old one must not block a change.
        """
        now, then = self._step_lookup(), self._step_lookup(steps)
        roles = self.steps.role_lookup()
        broken: dict[str, list[str]] = {}
        for workflow_id in sorted(self.store.ids()):
            try:
                workflow, _ = self.resolve(workflow_id)
            except PlannerError:
                continue  # an unreadable file is not this change's doing
            if flows and (workflow.id, workflow.version) in flows:
                continue
            after = self._problems(
                workflow, lambda ref: self._workflow_lookup(ref, flows), then, roles
            )
            if not after:
                continue
            before = self._problems(workflow, self._workflow_lookup, now, roles)
            if added := [f"{n + ': ' if n else ''}{m}" for n, m in after if (n, m) not in before]:
                broken[f"{workflow.id}@{workflow.version}"] = added
        if broken:
            raise BreaksWorkflows(item, broken)

    def _retest(self, contains: Callable[[Instance], bool]) -> None:
        """Start the record of every workflow that contains a changed item again: its runs
        proved the old content, so a tested one is a draft until a new task passes."""
        for workflow_id in sorted(self.store.ids()):
            for layer, version in self.store.versions(workflow_id):
                try:
                    workflow = self.store.load(workflow_id, version, layer)
                    if not any(contains(instance) for instance in self._tree(workflow).walk()):
                        continue
                except PlannerError:
                    continue
                self.runs.forget(workflow_id, version)
                if workflow.status == "tested" and self.store.writable(layer):
                    self.store.save(workflow.with_version(version, "draft"), layer)

    def edit_step(self, command: EditStep) -> StepEntryDto:
        """Edit a step, checked against the workflows that use it."""
        changed: list[Step] = []

        def before_replace(old: Step, new: Step) -> None:
            elsewhere = [u for u in self.steps.usage.pinned_by(new.id, new.version) if " (" in u]
            if elsewhere and old.interface != new.interface:
                raise BreaksWorkflows(
                    str(new.ref),
                    {u: ["its inputs, outputs or parameters change"] for u in elsewhere},
                )
            self._refuse_breaking(str(new.ref), steps={(new.id, new.version): new})
            if not old.same_work(new):
                changed.append(new)

        entry = self.steps.edit(command, before_replace)
        for step in changed:
            self._retest(partial(_runs, step.ref))
        return entry

    def _own_steps(self, workflow: Workflow) -> tuple[Workflow, dict[tuple[str, int], Step]]:
        """The workflow on new versions of the steps only it uses, and those versions."""
        copies: dict[StepRef, Step] = {}
        nodes = dict(workflow.nodes)
        for key, node in workflow.nodes.items():
            ref = node.uses
            if node.kind == "workflow" or not isinstance(ref, StepRef):
                continue
            if ref not in copies:
                step = self._lookup(ref)
                if step is None or self.steps.owner(ref.id) != workflow.id:
                    continue
                taken = [v for _, v in self.steps.store.versions(ref.id)]
                taken += [c.version for c in copies.values() if c.id == ref.id]
                copies[ref] = step.with_version(next_version(taken))
            nodes[key] = replace(node, uses=copies[ref].ref)
        return replace(workflow, nodes=nodes), {(s.id, s.version): s for s in copies.values()}

    def resolve(self, workflow_id: str, version: int | None = None) -> tuple[Workflow, str]:
        found = self.store.versions(workflow_id)
        if version is not None:
            found = [(layer, v) for layer, v in found if v == version]
        if not found:
            name = workflow_id if version is None else f"{workflow_id}@{version}"
            raise UnknownWorkflow(f"No workflow {name!r} in the workflow store.")
        order = {layer: i for i, layer in enumerate(self.store.layers())}
        layer, number = max(found, key=lambda item: (item[1], -order[item[0]]))
        return self.store.load(workflow_id, number, layer), layer

    def entry(
        self, workflow: Workflow, layer: str, outcome: str, expand: Collection[str] = ()
    ) -> WorkflowEntryDto:
        tree = self._tree(workflow)
        skills: dict[str, None] = {}
        agents: dict[str, None] = {}
        warnings: dict[str, None] = {}
        for step in (s for instance in tree.walk() for s in instance.steps.values()):
            report = self.steps.capabilities(step)
            skills.update(dict.fromkeys(report.missing_skills))
            agents.update(dict.fromkeys(report.missing_agents))
            if report.note:
                warnings[report.note] = None
        warnings.update(
            dict.fromkeys(workflow.unnecessary_edges(self._lookup, roles=self.steps.role_lookup()))
        )
        incomplete = tuple(
            to_incomplete_step_dto(composition.flat_id(instance.path, key), step)
            for instance in tree.walk()
            for key, step in instance.steps.items()
            if step.incomplete
        )
        if incomplete:
            nodes = ", ".join(item.node for item in incomplete)
            warnings[f"{len(incomplete)} step(s) have no prompt yet: {nodes}"] = None
        dto = WorkflowDto(
            id=workflow.id,
            version=workflow.version,
            status=workflow.status,
            description=workflow.description,
            params={k: WorkflowParamDto.model_validate(p) for k, p in workflow.params.items()},
            diagram=workflow.diagram,
            nodes={
                k: WorkflowNodeDto(
                    kind=n.kind,
                    label=n.label,
                    uses=n.reference,
                    with_params=dict(n.with_),
                    resolve=None if n.resolve is None else str(n.resolve),
                    by=n.decider,
                    when=dict(n.when),
                    max_loops=n.max_loops,
                    outputs=dict(n.outputs),
                    worker=None if n.worker is None else WorkerDto.model_validate(n.worker),
                    variant=n.variant,
                )
                for k, n in workflow.nodes.items()
            },
            edges=tuple(
                EdgeDto(source=e.source, target=e.target, label=e.label) for e in workflow.edges
            ),
            inputs=workflow.inputs,
            outputs=workflow.outputs,
        )
        return WorkflowEntryDto.model_validate(
            {
                "workflow": dto,
                "layer": layer,
                "versions": tuple(sorted({v for _, v in self.store.versions(workflow.id)})),
                "pinned_by": self.usage.pinned_by(workflow.id, workflow.version),
                "needs_human": composition.unresolved_decisions(tree),
                "missing_skills": tuple(skills),
                "missing_agents": tuple(agents),
                "warnings": tuple(warnings),
                "stats": self._stats(workflow),
                "mermaid": render_mermaid(workflow, tree, expand),
                "paths": composition.paths(tree),
                "outcome": outcome,
                "incomplete_steps": incomplete,
            }
        )

    def _writable(self, layer: str) -> None:
        if not self.store.writable(layer):
            raise InvalidWorkflow(f"The {layer} workflow store is read-only.")

    def create(self, command: CreateWorkflow) -> WorkflowEntryDto:
        self._writable(command.layer)
        workflow = self.codec.decode(command.text)
        if command.workflow_id is not None and command.workflow_id != workflow.id:
            raise InvalidWorkflow(
                f"The document defines {workflow.id!r}, not {command.workflow_id!r}."
            )
        workflow = workflow.with_version(1, "draft")
        self.check(workflow)
        if existing := self.store.versions(workflow.id):
            current, layer = self.resolve(workflow.id)
            if existing == [(command.layer, 1)] and current.same_content(workflow):
                return self.entry(current, layer, "unchanged")
            raise WorkflowExists(
                f"Workflow {workflow.id!r} already exists in the {layer} workflow store.",
                {"layer": layer, "version": current.version},
            )
        self.store.save(workflow, command.layer)
        return self.entry(workflow, command.layer, "created")

    def edit(self, command: EditWorkflow) -> WorkflowEntryDto:
        """Save the text over the version it changes, or as a new draft when that is asked for
        or the version lives in another layer. Tasks keep the copy they were built from."""
        self._writable(command.layer)
        current, layer = self.resolve(command.workflow_id, command.version)
        workflow = self.codec.decode(command.text)
        if workflow.id != command.workflow_id:
            raise InvalidWorkflow(
                f"The document defines {workflow.id!r}, not {command.workflow_id!r}."
            )
        if current.same_content(workflow) and not command.new_version:
            return self.entry(current, layer, "unchanged")
        if command.new_version or layer != command.layer:
            number = next_version(v for _, v in self.store.versions(workflow.id))
            workflow = workflow.with_version(number, "draft")
            steps: dict[tuple[str, int], Step] = {}
            if command.new_version:
                workflow, steps = self._own_steps(workflow)
            self.check(workflow, steps=steps)
            for step in steps.values():
                self.steps.store.save(step, command.layer)
            self.store.save(workflow, command.layer)
            return self.entry(workflow, command.layer, "versioned")
        same_work = current.same_work(workflow)
        workflow = workflow.with_version(current.version, current.status if same_work else "draft")
        self.check(workflow)
        name = f"{workflow.id}@{workflow.version}"
        self._refuse_breaking(name, flows={(workflow.id, workflow.version): workflow})
        self.store.save(workflow, command.layer)
        if not same_work:
            self._retest(lambda instance: instance.ref == name)
        return self.entry(workflow, command.layer, "saved")

    def delete(self, command: DeleteWorkflow) -> DeletedDto:
        """Refused while tasks pin a version, unless forced.

        Tasks copy their steps when they are created, so a forced delete never changes a task;
        it only drops the version's pins and run statistics.
        """
        self._writable(command.layer)
        versions = self._targets(command)
        pins = {v: self.usage.pinned_by(command.workflow_id, v) for v in versions}
        busy = {f"{command.workflow_id}@{v}": list(p) for v, p in pins.items() if p}
        if any(entry.startswith("workflow:") for held in busy.values() for entry in held):
            raise ItemInUse(
                f"Workflow {command.workflow_id!r} is used by other workflows; delete or edit "
                "them first (--force does not apply, the files would break).",
                {"pinned_by": busy},
            )
        if busy and not command.force:
            raise ItemInUse(
                f"Workflow {command.workflow_id!r} is pinned by tasks; tasks keep their own "
                "copy, so pass --force to delete it anyway.",
                {"pinned_by": busy},
            )
        for version in versions:
            self.store.delete(command.workflow_id, version, command.layer)
            # Another layer may still hold the same version; its records stay.
            if not any(v == version for _, v in self.store.versions(command.workflow_id)):
                self.usage.forget(command.workflow_id, version)
                self.runs.forget(command.workflow_id, version)
        return DeletedDto(
            id=command.workflow_id,
            layer=command.layer,
            versions=versions,
            forgotten_pins=tuple(p for ps in pins.values() for p in ps),
        )

    def preview_delete(self, command: DeleteWorkflow) -> DeletePreviewDto:
        """What `delete` would remove and everything that holds it; nothing changes."""
        versions = self._targets(command)
        tasks: dict[str, None] = {}
        workflows: list[WorkflowUseDto] = []
        waiting = [(command.workflow_id, version) for version in versions]
        seen = set(waiting)
        while waiting:
            workflow_id, version = waiting.pop(0)
            for entry in self.usage.pinned_by(workflow_id, version):
                kind, _, rest = entry.partition(":")
                if kind == "task":
                    if workflow_id == command.workflow_id:
                        tasks[rest] = None
                    continue
                name, _, project = rest.partition(" (")
                workflows.append(
                    WorkflowUseDto(
                        workflow=name,
                        uses=f"{workflow_id}@{version}",
                        project=project.removesuffix(")") or None,
                    )
                )
                user = StepRef.parse(name)
                # A user in another project is not resolved here: its IDs are its own.
                if not project and user.version is not None:
                    key = (user.id, user.version)
                    if key not in seen:
                        seen.add(key)
                        waiting.append(key)
        return DeletePreviewDto(
            id=command.workflow_id,
            layer=command.layer,
            versions=versions,
            workflows=tuple(workflows),
            tasks=tuple(tasks),
        )

    def _targets(self, command: DeleteWorkflow) -> tuple[int, ...]:
        found = self.store.versions(command.workflow_id)
        versions = targets(found, command.layer, command.version)
        if not versions:
            name = command.workflow_id + (f"@{command.version}" if command.version else "")
            raise UnknownWorkflow(f"No workflow {name!r} in the {command.layer} workflow store.")
        return versions

    def pin(self, ref: str, task_id: str) -> None:
        parsed = StepRef.parse(ref)
        if parsed.version is None:
            raise InvalidWorkflow(f"Pin an exact version, not {ref!r}.")
        self.usage.pin(parsed.id, parsed.version, task_id)

    def holds(self, ref: str, task_id: str) -> RecordsDto:
        """The pin files and run records the task holds for this version; nothing changes."""
        workflow_id, version = self._records_of(ref)
        return RecordsDto(
            pins=self.usage.holds(workflow_id, version, task_id),
            runs=self.runs.holds(workflow_id, version, task_id),
        )

    def release(self, ref: str, task_id: str) -> RecordsDto:
        """Remove the pin files and run records the task holds for this version.

        The workflow need not exist any more: a deleted version holds nothing.
        """
        workflow_id, version = self._records_of(ref)
        return RecordsDto(
            pins=self.usage.release(workflow_id, version, task_id),
            runs=self.runs.release(workflow_id, version, task_id),
        )

    @staticmethod
    def _records_of(ref: str) -> tuple[str, int]:
        parsed = StepRef.parse(ref)
        if parsed.version is None:
            raise InvalidWorkflow(f"Name an exact version, not {ref!r}.")
        return parsed.id, parsed.version

    def _stats(self, workflow: Workflow) -> RunStatsDto:
        # Only task pins are runs; a workflow file that uses this version is not.
        started = [
            p for p in self.usage.pinned_by(workflow.id, workflow.version) if p.startswith("task:")
        ]
        runs = self.runs.runs(workflow.id, workflow.version)
        return RunStatsDto(
            started=len(started),
            finished=sum(r.finished for r in runs),
            passed=sum(r.passed for r in runs),
            failed_attempts=sum(r.failed_attempts for r in runs),
        )

    def record_run(self, ref: str, run: RunRecord) -> None:
        parsed = StepRef.parse(ref)
        if parsed.version is None:
            raise InvalidWorkflow(f"Record runs against an exact version, not {ref!r}.")
        self.runs.record(parsed.id, parsed.version, run)

    def promote(self, ref: str) -> WorkflowEntryDto:
        """Mark a version tested once a task built from it finished and passed verify.

        Only the status changes. A read-only (built-in) version is promoted by a project
        copy, which takes precedence over it.
        """
        parsed = StepRef.parse(ref)
        if parsed.version is None:
            raise InvalidWorkflow(f"Promote an exact version such as {parsed.id}@1.")
        workflow, layer = self.resolve(parsed.id, parsed.version)
        if workflow.status == "tested":
            return self.entry(workflow, layer, "unchanged")
        drafts = tuple(
            dict.fromkeys(
                instance.ref
                for instance in self._tree(workflow).walk()
                if instance.parent is not None and instance.workflow.status != "tested"
            )
        )
        if drafts:
            raise PromotionRefused(
                f"Workflow {workflow.id}@{workflow.version} uses sub-workflows that are not "
                f"tested: {list(drafts)}",
                {"drafts": list(drafts)},
            )
        runs = self.runs.runs(workflow.id, workflow.version)
        if not any(r.passed for r in runs):
            raise PromotionRefused(
                f"No task built from {workflow.id}@{workflow.version} has finished and passed "
                "verify yet.",
                {
                    "runs": [r.task_id for r in runs],
                    "finished": [r.task_id for r in runs if r.finished],
                },
            )
        target = layer if self.store.writable(layer) else "project"
        promoted = workflow.with_version(workflow.version, "tested")
        self.store.save(promoted, target)
        return self.entry(promoted, target, "promoted")

    def export(self, ref: str) -> BundleDto:
        """The workflow version and every step version it pins, in one portable document."""
        parsed = StepRef.parse(ref)
        workflow, _ = self.resolve(parsed.id, parsed.version)
        self.check(workflow)
        steps: dict[str, Step] = {}
        flows: dict[str, Workflow] = {}
        for instance in self._tree(workflow).walk():
            flows.setdefault(instance.ref, instance.workflow)
            for step in instance.steps.values():
                steps[str(step.ref)] = step
            roles = self.steps.role_lookup()
            for node in instance.workflow.nodes.values():
                if not isinstance(node.uses, RoleRef):
                    continue
                variants = candidate_variants(instance.workflow, node)
                for variant in () if isinstance(variants, str) else variants:
                    found = roles(node.uses, variant)
                    if not isinstance(found, RoleMiss):
                        steps[str(found.ref)] = found
        content = self.bundles.encode(
            [self.steps.codec.encode(s) for s in steps.values()],
            [self.codec.encode(w) for w in flows.values()],
        )
        return BundleDto(
            steps=tuple(steps),
            workflows=tuple(flows),
            outcome="exported",
            content=content,
        )

    def import_bundle(self, text: str, layer: str = "project") -> BundleDto:
        """Add every workflow and step version of a bundle, or nothing.

        A version already present with the same content is skipped; one with different
        content is a conflict, because a version never changes once shared.
        """
        self._writable(layer)
        step_texts, workflow_texts = self.bundles.decode(text)
        steps = [self.steps.codec.decode(t) for t in step_texts]
        workflows = [self.codec.decode(t) for t in workflow_texts]
        incoming = {(s.id, s.version): s for s in steps}
        conflicts: list[str] = []
        new_steps: list[Step] = []
        for step in steps:
            if not self.store_has(self.steps.store, step, conflicts, step.same_content):
                new_steps.append(step)
        new_workflows: list[Workflow] = []
        for workflow in workflows:
            if not self.store_has(self.store, workflow, conflicts, workflow.same_content):
                new_workflows.append(workflow)
        if conflicts:
            raise BundleConflict(
                "These versions already exist with different content: " + ", ".join(conflicts),
                {"conflicts": conflicts},
            )

        def lookup(ref: StepRef) -> Step | None:
            if ref.version is not None and (ref.id, ref.version) in incoming:
                return incoming[(ref.id, ref.version)]
            return self._lookup(ref)

        arriving = {(w.id, w.version): w for w in workflows}

        def flows(ref: StepRef) -> Workflow | None:
            return self._workflow_lookup(ref, arriving)

        roles = self.steps.role_lookup([(layer, s) for s in steps])
        for workflow in new_workflows:
            if problems := self._problems(workflow, flows, lookup, roles):
                raise _message(workflow, problems, " in the bundle")
        for step in new_steps:
            self.steps.store.save(step, layer)
        for workflow in new_workflows:
            self.store.save(workflow, layer)
        added = [str(s.ref) for s in new_steps] + [f"{w.id}@{w.version}" for w in new_workflows]
        return BundleDto(
            steps=tuple(str(s.ref) for s in steps),
            workflows=tuple(f"{w.id}@{w.version}" for w in workflows),
            outcome="imported" if added else "unchanged",
            added=tuple(added),
        )

    @staticmethod
    def store_has[T: (Step, Workflow)](
        store: IVersionedStore[T],
        item: T,
        conflicts: list[str],
        same: Callable[[T], bool],
    ) -> bool:
        """Whether the store already holds this version; a differing copy is a conflict."""
        for held_layer, version in store.versions(item.id):
            if version == item.version:
                if not same(store.load(item.id, version, held_layer)):
                    conflicts.append(f"{item.id}@{item.version} ({held_layer})")
                return True
        return False

    def show(self, ref: str, expand: Collection[str] = ()) -> WorkflowEntryDto:
        parsed = StepRef.parse(ref)  # workflow refs share the ID@VERSION syntax
        workflow, layer = self.resolve(parsed.id, parsed.version)
        return self.entry(workflow, layer, "current", expand)

    def document(self, ref: str) -> str:
        parsed = StepRef.parse(ref)
        return self.codec.encode(self.resolve(parsed.id, parsed.version)[0])

    def list(self) -> tuple[WorkflowEntryDto, ...]:
        return tuple(self.show(i) for i in sorted(self.store.ids()))

    def validate(self, text: str) -> WorkflowEntryDto:
        workflow = self.codec.decode(text)
        self.check(workflow)
        return self.entry(workflow, "", "valid")
