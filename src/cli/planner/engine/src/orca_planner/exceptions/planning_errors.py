from collections.abc import Mapping, Sequence

from orca_planner.exceptions.base import (
    ApplicationException,
    DomainException,
    InfrastructureException,
)


class EmptyDocument(DomainException):
    __error_code__ = "empty_document"
    next_steps = ("Supply a nonblank value or document and retry.",)

    def __init__(self, label: str) -> None:
        super().__init__(f"{label} must contain text.")


class InvalidIdentifier(DomainException):
    __error_code__ = "invalid_id"
    next_steps = (
        "Use 1-64 lowercase letters, digits, '.', '_' or '-', starting with a letter or digit.",
    )

    def __init__(self, label: str, value: str) -> None:
        super().__init__(f"{label} {value!r} is not a valid identifier.")


class TaskExists(ApplicationException):
    __error_code__ = "task_exists"
    next_steps = (
        "Inspect the existing task with 'orca-planner task show TASK_ID' or choose a new ID.",
    )


class UnknownTask(ApplicationException):
    __error_code__ = "unknown_task"
    __http_error__ = 404
    next_steps = (
        "Check the task ID and --store path, or create a task with 'orca-planner task create'.",
    )


class StoreError(InfrastructureException):
    __error_code__ = "store_error"
    next_steps = ("Check the database path and permissions, then retry.",)


class OutputInPlanStore(InfrastructureException):
    __error_code__ = "output_in_plan_store"
    next_steps = ("Move the output outside the plan store, then run step complete again.",)

    def __init__(self, output: str, path: str, store: str) -> None:
        super().__init__(
            f"Output {output!r} is {path}, inside the plan store {store}. Move it out of the "
            "plan store (into your worktree or a temporary folder) and run step complete again.",
            {"output": output, "path": path, "store": store},
        )


class InvalidRecord(InfrastructureException):
    __error_code__ = "invalid_record"
    next_steps = ("Recover the store from a known good backup.",)

    @staticmethod
    def missing_member(plan_id: str, task_id: str) -> "InvalidRecord":
        """A plan lists a task that is gone; an interrupted plan delete leaves this state."""
        return InvalidRecord(
            f"Plan {plan_id!r} lists the missing task {task_id!r}: an interrupted "
            f"'plan delete {plan_id} --force --yes' is finished by repeating it."
        )


class WorkflowGate(DomainException):
    __error_code__ = "workflow_gate"
    next_steps = ("Inspect the current requirements with 'orca-planner plan show PLAN_ID --json'.",)


class OrcaUnavailable(InfrastructureException):
    __error_code__ = "orca_unavailable"
    next_steps = ("Inspect the Orca run and use 'orca-planner orca reconcile' before retrying.",)


class InvalidDiagram(ApplicationException):
    __error_code__ = "invalid_diagram"
    next_steps = ("Fix the listed nodes and run 'orca-planner diagram validate FILE'.",)


class InvalidConclusion(DomainException):
    __error_code__ = "invalid_conclusion"
    next_steps = (
        "Write the conclusion with the sections Decisions, Gotchas, Do differently and Evidence.",
    )


class MemoryUnavailable(InfrastructureException):
    __error_code__ = "memory_unavailable"
    next_steps = ("Check the [memory] settings in .orca-planner/config.toml.",)


def _describe(errors: Sequence[Mapping[str, object]], noun: str) -> tuple[str, dict[str, object]]:
    """Join error items (task, node, output, line, message) into one message and metadata."""
    parts: list[str] = []
    for error in errors:
        task, node, line = error.get("task"), error.get("node"), error.get("line")
        prefix = "" if task is None else f"{task}: " if node is None else f"{task}:{node}: "
        suffix = f" (line {line})" if line else ""
        parts.append(f"{prefix}{error['message']}{suffix}")
    message = f"{len(parts)} {noun} error(s): " + "; ".join(parts)
    return message, {"errors": [dict(error) for error in errors]}


class InvalidPlan(DomainException):
    __error_code__ = "invalid_plan"
    next_steps = ("Fix the listed tasks and links and run the command again; nothing changed.",)

    @classmethod
    def of(cls, errors: Sequence[Mapping[str, object]]) -> "InvalidPlan":
        """One error carrying every problem; each has task, node, output, line and message."""
        message, metadata = _describe(errors, "plan")
        return cls(message, metadata)


class InvalidPlanFile(ApplicationException):
    __error_code__ = "invalid_plan_file"
    next_steps = (
        "Fix the listed tasks and links in the plan file and run the command again; nothing changed.",
    )

    @classmethod
    def of(cls, errors: Sequence[Mapping[str, object]]) -> "InvalidPlanFile":
        """One error carrying every problem; each has task, node, output, line and message."""
        message, metadata = _describe(errors, "plan file")
        return cls(message, metadata)


class PlanExists(ApplicationException):
    __error_code__ = "plan_exists"
    next_steps = ("Inspect it with 'orca-planner plan show PLAN_ID' or choose a new ID.",)


class PlanSealed(ApplicationException):
    __error_code__ = "plan_sealed"
    next_steps: tuple[str, ...] = (
        "Tasks can only be added to a plan made with 'plan create'. Edit the plan "
        "file and compile a new plan, or create an open one.",
    )

    def __init__(
        self,
        message: str,
        metadata: Mapping[str, object] | None = None,
        *,
        next_steps: tuple[str, ...] | None = None,
    ) -> None:
        super().__init__(message, metadata)
        if next_steps is not None:
            self.next_steps = next_steps


class SealedPlanEdit(DomainException):
    __error_code__ = "plan_sealed"
    __http_error__ = 409

    def __init__(self, plan_id: str) -> None:
        super().__init__(
            f"Plan {plan_id!r} was compiled from a file and cannot be edited.",
            {"plan_id": plan_id},
        )
        self.next_steps = (
            "Edit the plan file, run "
            f"'orca-planner plan delete {plan_id} --force --yes', then compile it again.",
        )


class IncompletePlan(ApplicationException):
    __error_code__ = "incomplete_plan"

    def __init__(self, plan_id: str, task_id: str) -> None:
        super().__init__(
            f"Plan {plan_id!r} lists the missing task {task_id!r}.",
            {"plan_id": plan_id, "task_id": task_id},
        )
        self.next_steps = (
            f"Finish the interrupted delete with 'orca-planner plan delete {plan_id} --force --yes'.",
        )


class PlanDecisionsNeedPerson(WorkflowGate):
    def __init__(self, plan_id: str, decisions: Sequence[str]) -> None:
        super().__init__(
            f"Plan {plan_id!r} cannot drop the human in the loop: decisions "
            f"{list(decisions)} have no resolve rule and no agent.",
            {"plan_id": plan_id, "decisions": list(decisions)},
        )
        self.next_steps = (
            "Give each decision a resolve rule or `by: agent` in its workflow, or keep --hitl.",
        )


class PlanBound(ApplicationException):
    __error_code__ = "plan_bound"
    next_steps = (
        "The plan already has a coordinator workspace; read it with "
        "'orca-planner orca start PLAN_ID --yes', or repeat with --replace to move the plan.",
    )


class WorkspaceBound(ApplicationException):
    __error_code__ = "workspace_bound"
    next_steps = (
        "A workspace coordinates one plan. Bind this plan to another workspace, or "
        "read the plan that holds this one with 'orca-planner plan show PLAN_ID', or repeat "
        "with --replace to take the workspace from it.",
    )


class UnknownPlan(ApplicationException):
    __error_code__ = "unknown_plan"
    __http_error__ = 404
    next_steps = (
        "Check the plan ID and --store path, or run 'orca-planner plan create PLAN_ID "
        "--hitl|--no-hitl --yes' or 'orca-planner plan compile FILE --yes'.",
    )


class TaskUnfinished(DomainException):
    __error_code__ = "task_unfinished"
    next_steps = ("Finish and review the task, or repeat with --force to delete it anyway.",)

    def __init__(self, task_id: str, next_step: str) -> None:
        super().__init__(
            f"Task {task_id!r} is not finished (next step: {next_step}); "
            "deleting it would drop work in progress.",
            {"task_id": task_id, "next_step": next_step},
        )


class TaskOutputsUsed(DomainException):
    __error_code__ = "task_outputs_used"

    def __init__(self, task_id: str, plan_id: str, used_by: Sequence[str]) -> None:
        super().__init__(
            f"Task {task_id!r} cannot be deleted: {list(used_by)} of plan {plan_id!r} "
            "take what it produces.",
            {"task_id": task_id, "plan_id": plan_id, "used_by": list(used_by)},
        )
        self.next_steps = (
            f"Delete the tasks that use it first: {', '.join(used_by)}. --force does not apply.",
        )


class PlanStepActive(DomainException):
    __error_code__ = "plan_step_active"
    next_steps = (
        "Settle the step with 'orca-planner step complete' or 'orca-planner step fail', or "
        "give it back with 'orca-planner step release', then repeat the command. --force does "
        "not apply.",
    )

    def __init__(self, plan_id: str, task_id: str, step_id: str) -> None:
        super().__init__(
            f"Plan {plan_id!r} has a claimed step: step {step_id!r} of task {task_id!r} is "
            "being worked on.",
            {"plan_id": plan_id, "task_id": task_id, "step_id": step_id},
        )


class PlanStopped(DomainException):
    __error_code__ = "plan_stopped"

    def __init__(self, plan_id: str) -> None:
        super().__init__(
            f"Plan {plan_id!r} is stopped, so no step can start.", {"plan_id": plan_id}
        )
        self.next_steps = (
            "Start nothing else in this plan; record the results of steps that already run. "
            "A person continues it with "
            f"'orca-planner plan resume {plan_id} --yes'.",
        )


class WorkerNotStopped(DomainException):
    __error_code__ = "worker_not_stopped"

    def __init__(self, step_id: str, assignment: str, dispatch_id: str | None) -> None:
        super().__init__(
            f"Assignment {assignment!r} of step {step_id!r} was given to an Orca worker that "
            "may still be running.",
            {"step_id": step_id, "assignment": assignment, "dispatch_id": dispatch_id},
        )
        stop = (
            f"Stop it with 'orca orchestration worker-stop --dispatch {dispatch_id}'"
            if dispatch_id
            else "Find it with 'orca-planner orca reconcile' and stop it"
        )
        self.next_steps = (f"{stop}, then repeat with --force.",)


class PlanUnfinished(DomainException):
    __error_code__ = "plan_unfinished"
    next_steps = ("Finish the tasks, or repeat with --force to delete the plan anyway.",)

    def __init__(self, plan_id: str, tasks: Sequence[str]) -> None:
        super().__init__(
            f"Plan {plan_id!r} has unfinished tasks {list(tasks)}; deleting it would drop "
            "work in progress.",
            {"plan_id": plan_id, "tasks": list(tasks)},
        )


class PlanFinished(DomainException):
    __error_code__ = "plan_finished"
    next_steps = ("A finished plan is history; repeat with --force to delete it.",)

    def __init__(self, plan_id: str) -> None:
        super().__init__(
            f"Plan {plan_id!r} is finished and kept as history.",
            {"plan_id": plan_id},
        )


class PlanBoundToWorkspace(DomainException):
    __error_code__ = "plan_bound"
    next_steps = (
        "The plan has a coordinator workspace; repeat with --force to delete the plan "
        "and its workspace receipt.",
    )

    def __init__(self, plan_id: str, workspace: str) -> None:
        super().__init__(
            f"Plan {plan_id!r} is bound to the coordinator workspace {workspace!r}.",
            {"plan_id": plan_id, "workspace": workspace},
        )


class TaskStarted(DomainException):
    __error_code__ = "task_started"
    next_steps = (
        "A task can only be edited before any claim, evidence or decision. Delete the plan "
        "with 'orca-planner plan delete PLAN_ID --force --yes' and create it again.",
    )

    def __init__(self, task_id: str, reason: str) -> None:
        super().__init__(
            f"Task {task_id!r} has started ({reason}) and can no longer be edited.",
            {"task_id": task_id, "reason": reason},
        )


class TaskProjectFixed(TaskStarted):
    next_steps = ("Pick a workspace of that project, or make another plan for the new one.",)

    def __init__(self, task_id: str, reason: str, project: str) -> None:
        DomainException.__init__(
            self,
            f"Task {task_id!r} has started in {project} ({reason}), so its plan cannot move "
            "to a workspace of another project.",
            {"task_id": task_id, "reason": reason, "project": project},
        )


class PlanTaskStarted(TaskStarted):
    def __init__(self, plan_id: str, task_id: str, reason: str) -> None:
        DomainException.__init__(
            self,
            f"Task {task_id!r} of plan {plan_id!r} has started ({reason}), so the plan's "
            "human-in-the-loop setting can no longer change.",
            {"plan_id": plan_id, "task_id": task_id, "reason": reason},
        )
        self.next_steps = (
            "Change only --name and --description, or delete the plan with "
            f"'orca-planner plan delete {plan_id} --force --yes' and create it again.",
        )


class MissingOrcaRepo(DomainException):
    __error_code__ = "missing_orca_repo"
    next_steps = ("Pass --repo id:REPO_ID, or set repo under [orca] in .orca-planner/config.toml.",)

    def __init__(self, step_id: str) -> None:
        super().__init__(
            f"No Orca repo for step {step_id!r}: pass --repo, or set repo under [orca] in "
            ".orca-planner/config.toml.",
            {"step_id": step_id},
        )


class PlacementOutsideProject(DomainException):
    __error_code__ = "placement_outside_project"
    next_steps = (
        "Pass --placement child or top-level with the repo of the task's project, or dispatch "
        "from a workspace of that project.",
    )

    def __init__(self, step_id: str, project: str) -> None:
        super().__init__(
            f"Step {step_id!r} belongs to {project!r}, which this workspace is not a checkout "
            "of: a current worker would write into the wrong repository.",
            {"step_id": step_id, "project": project},
        )


class UnknownWorkerModel(DomainException):
    __error_code__ = "unknown_worker_model"
    next_steps = (
        "Use a model id starting with claude- (Claude) or gpt- / codex- (Codex), "
        "such as claude-sonnet-5-5.",
    )

    def __init__(self, model: str, prefixes: tuple[str, ...]) -> None:
        super().__init__(
            f"Unknown worker model {model!r}: orca-planner derives the Orca agent from the "
            "model id prefix.",
            {"model": model, "prefixes": list(prefixes)},
        )


class MissingWorkerModel(DomainException):
    __error_code__ = "missing_worker_model"
    next_steps = (
        "Pass --model MODEL (such as claude-sonnet-5-5), declare worker.model on the step or "
        "the workflow node, or set model under [orca] in .orca-planner/config.toml.",
    )

    def __init__(self, step_id: str, legacy_agent: str | None = None) -> None:
        metadata: dict[str, str] = {"step_id": step_id}
        hint = "."
        if legacy_agent is not None:
            metadata["legacy_agent"] = legacy_agent
            hint = (
                f" (its stored worker names the agent {legacy_agent!r}, which no longer "
                "selects a model)."
            )
        super().__init__(
            f"Step {step_id!r} has no model: pass --model, or declare worker.model on its "
            f"step definition or workflow node{hint}",
            metadata,
        )


class MissingRequirements(DomainException):
    __error_code__ = "missing_requirements"
    next_steps = (
        "Install what is missing, or run on a machine that has it.",
        "Or pass --allow-missing to go ahead anyway.",
    )

    def __init__(self, step_id: str, skills: Sequence[str], agents: Sequence[str]) -> None:
        names = [f"skill {s}" for s in skills] + [f"agent {a}" for a in agents]
        super().__init__(
            f"Step {step_id!r} requires what is not installed: {', '.join(names)}.",
            {"step_id": step_id, "missing_skills": list(skills), "missing_agents": list(agents)},
        )


class IncompleteStepDefinition(ApplicationException):
    __error_code__ = "incomplete_step_definition"
    next_steps = (
        "Fill the prompt with 'orca-planner step-definition edit STEP_ID' (worker steps also "
        "need a done_when check).",
        "Then pin the new step version in the workflow with 'orca-planner workflow edit "
        "WORKFLOW_ID' and run 'orca-planner task create' again.",
    )

    def __init__(self, workflow: str, incomplete: Sequence[tuple[str, str]]) -> None:
        """`incomplete` is (node, step ref) per step that still needs a prompt."""
        nodes = [node for node, _ in incomplete]
        steps = [step for _, step in incomplete]
        super().__init__(
            f"Workflow {workflow!r} has step definitions that are not filled in yet: "
            f"{', '.join(steps)}.",
            {"workflow": workflow, "nodes": nodes, "steps": steps},
        )


PLACEMENT_VALUES: tuple[str, ...] = ("child", "current", "top-level")


class InvalidPlacement(DomainException):
    __error_code__ = "invalid_placement"
    next_steps = ("Use child, current or top-level.",)

    def __init__(self, value: str) -> None:
        super().__init__(
            f"Unknown worker placement {value!r}: use child, current or top-level.",
            {"value": value, "allowed": list(PLACEMENT_VALUES)},
        )


class InvalidLockPath(DomainException):
    __error_code__ = "invalid_lock_path"
    next_steps = ("Give a path relative to the repository root, `.` for all of it, or @commit.",)

    def __init__(self, path: str) -> None:
        super().__init__(f"{path!r} is not a path inside the repository.", {"path": path})


class PathsLocked(DomainException):
    __error_code__ = "paths_locked"
    next_steps = (
        "Work on other files, or run the same command again with --wait SECONDS.",
        "See every lock with 'orca-planner step locks TASK_ID'.",
    )

    def __init__(self, holders: Sequence[Mapping[str, str]]) -> None:
        named = ", ".join(f"{h['path']} (step {h['step']}, {h['assignment']})" for h in holders)
        super().__init__(f"Locked by another step: {named}.", {"holders": list(holders)})


class LockWaitRefused(DomainException):
    __error_code__ = "lock_wait_refused"
    next_steps = (
        "Commit your work, release it with 'orca-planner step unlock', then lock every path "
        "you need in one call.",
    )

    def __init__(self, held: Sequence[str]) -> None:
        super().__init__(
            f"Waiting while holding {list(held)} could block both steps forever.",
            {"held": list(held)},
        )


class DispatchConflict(WorkflowGate):
    next_steps = (
        "Retry with the placement it was reserved with: --placement child for one reserved "
        "while child was the default, --placement top-level for one reserved before placement "
        "existed. Or inspect the assignment with 'orca-planner task show TASK_ID --json'.",
    )


class MissingCoordinatorModel(MissingWorkerModel):
    next_steps = ("Set coordinator_model or model under [orca] in .orca-planner/config.toml.",)

    def __init__(self, plan_id: str) -> None:
        DomainException.__init__(
            self,
            f"No coordinator model for plan {plan_id!r}: set coordinator_model or model "
            "under [orca] in .orca-planner/config.toml.",
            {"plan_id": plan_id},
        )


class MissingCoordinatorRepo(MissingOrcaRepo):
    next_steps = (
        "Set repo under [orca] in .orca-planner/config.toml: a coordinator workspace is "
        "always top-level.",
    )

    def __init__(self, plan_id: str) -> None:
        DomainException.__init__(
            self,
            f"No Orca repo for the plan {plan_id!r} workspace: set repo under [orca] in "
            ".orca-planner/config.toml.",
            {"plan_id": plan_id},
        )


class InvalidProject(DomainException):
    __error_code__ = "invalid_project"
    next_steps = ("Pass an absolute project directory, such as /work/app or C:\\work\\app.",)

    def __init__(self, value: str, reason: str) -> None:
        super().__init__(
            f"Invalid project {value!r}: {reason}.", {"value": value, "reason": reason}
        )


class InvalidTicket(DomainException):
    __error_code__ = "invalid_ticket"
    next_steps = (
        "Give the ticket as --ticket provider=jira --ticket key=PROJ-42 "
        "--ticket url=https://...; title and account are optional.",
    )

    def __init__(self, reason: str) -> None:
        super().__init__(f"Invalid ticket: {reason}.", {"reason": reason})


class StoreClash(ApplicationException):
    __error_code__ = "store_clash"
    next_steps = (
        "Rename the clashing plan or task in the source store, or rerun the import with "
        "--skip-clashes to leave them out.",
    )

    def __init__(self, clashes: Sequence[Mapping[str, object]]) -> None:
        listed = ", ".join(f"{c.get('kind')} {c.get('id')!r}" for c in clashes)
        super().__init__(
            f"Import stopped, nothing written: these records already exist in the target "
            f"store with other content: {listed}.",
            {"clashes": [dict(c) for c in clashes]},
        )


class ProjectUnavailable(InfrastructureException):
    __error_code__ = "project_unavailable"
    next_steps = (
        "Restore the project folder, or move the task with 'orca-planner task edit TASK_ID "
        "--project PATH' while it is unstarted.",
    )

    def __init__(self, project: str) -> None:
        super().__init__(f"The project folder {project!r} does not exist.", {"project": project})
