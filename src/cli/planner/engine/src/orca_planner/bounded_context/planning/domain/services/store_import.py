"""Decide, record by record, whether a plan or task from another store can be imported."""

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Literal

RecordKind = Literal["plan", "task"]
Outcome = Literal["new", "unchanged", "clash"]
ClashReason = Literal["different_content", "different_plan", "member_clash", "plan_clash"]


@dataclass(frozen=True, slots=True)
class EvidenceHash:
    path: str  # relative to the evidence folder, "/" separators
    sha256: str


@dataclass(frozen=True, slots=True)
class StoreRecord:
    """A plan or task in canonical form, comparable across stores and backends."""

    kind: RecordKind
    id: str
    document: Mapping[str, object]  # full-form dump, evidence folder replaced by "@evidence"
    evidence: tuple[EvidenceHash, ...] = ()
    plan_id: str | None = None  # tasks: the owning plan
    members: tuple[str, ...] = ()  # plans: member task ids


@dataclass(frozen=True, slots=True)
class Verdict:
    kind: RecordKind
    id: str
    outcome: Outcome
    reason: ClashReason | None = None
    incoming_project: str | None = None
    existing_project: str | None = None


def _project_of(record: StoreRecord) -> str | None:
    project = record.document.get("project")
    if isinstance(project, Mapping):
        key = project.get("key")
        return key if isinstance(key, str) else None
    return None


def _display_of(record: StoreRecord | None) -> str | None:
    if record is None:
        return None
    project = record.document.get("project")
    if isinstance(project, Mapping):
        display = project.get("display")
        return display if isinstance(display, str) else None
    return None


@dataclass(frozen=True, slots=True)
class _Shown:
    """Which project to show for a record in a clash: its own, else its plan's, else the source."""

    source: str | None
    incoming_plans: Mapping[str, str]
    existing_plans: Mapping[str, str]

    def incoming(self, record: StoreRecord) -> str | None:
        return self._of(record, self.incoming_plans) or self.source

    def existing(self, record: StoreRecord | None) -> str | None:
        return None if record is None else self._of(record, self.existing_plans)

    @staticmethod
    def _of(record: StoreRecord, plans: Mapping[str, str]) -> str | None:
        own = _display_of(record)
        if own is not None or record.kind == "task":
            return own
        return plans.get(record.id)


def _plan_projects(records: Sequence[StoreRecord]) -> dict[str, str]:
    shown: dict[str, str] = {}
    for record in records:
        display = _display_of(record)
        if record.kind == "task" and record.plan_id is not None and display is not None:
            shown.setdefault(record.plan_id, display)
    return shown


def _without_project(document: Mapping[str, object]) -> dict[str, object]:
    return {k: v for k, v in document.items() if k != "project"}


class StoreImportPlanner:
    """Classifies incoming records against a target store; pure and order-preserving."""

    @staticmethod
    def classify(
        incoming: Sequence[StoreRecord],
        existing: Sequence[StoreRecord],
        project_key: Callable[[str], str],
        *,
        source_project: str | None,
    ) -> tuple[Verdict, ...]:
        """One verdict per incoming record, in input order.

        An incoming task without a project counts as belonging to `source_project`. A task
        that clashes makes its plan clash and a plan that clashes makes its members clash,
        so a task is never imported without its plan.
        """
        found = {(r.kind, r.id): r for r in existing}
        source_key = project_key(source_project) if source_project else None
        shown = _Shown(source_project, _plan_projects(incoming), _plan_projects(existing))
        base: dict[tuple[RecordKind, str], Verdict] = {}
        for record in incoming:
            base[(record.kind, record.id)] = StoreImportPlanner._base(
                record, found.get((record.kind, record.id)), source_key, shown
            )
        clashing_plans = {
            rid for (kind, rid), v in base.items() if kind == "plan" and v.outcome == "clash"
        }
        clashing_tasks = {
            rid for (kind, rid), v in base.items() if kind == "task" and v.outcome == "clash"
        }
        verdicts: list[Verdict] = []
        for record in incoming:
            verdict = base[(record.kind, record.id)]
            if verdict.outcome != "clash":
                if record.kind == "plan" and clashing_tasks.intersection(record.members):
                    verdict = _clash(record, found, "member_clash", shown)
                elif record.kind == "task" and record.plan_id in clashing_plans:
                    verdict = _clash(record, found, "plan_clash", shown)
            verdicts.append(verdict)
        return StoreImportPlanner._propagate(incoming, verdicts, found, shown)

    @staticmethod
    def _propagate(
        incoming: Sequence[StoreRecord],
        verdicts: list[Verdict],
        found: Mapping[tuple[RecordKind, str], StoreRecord],
        shown: _Shown,
    ) -> tuple[Verdict, ...]:
        # A plan turned into a clash by a member drags its other members along.
        plans = {r.id: r for r in incoming if r.kind == "plan"}
        bad = {v.id for v in verdicts if v.kind == "plan" and v.outcome == "clash"}
        result: list[Verdict] = []
        for record, verdict in zip(incoming, verdicts, strict=True):
            if (
                record.kind == "task"
                and verdict.outcome != "clash"
                and record.plan_id in bad
                and record.plan_id in plans
            ):
                verdict = _clash(record, found, "plan_clash", shown)
            result.append(verdict)
        return tuple(result)

    @staticmethod
    def _base(
        record: StoreRecord, other: StoreRecord | None, source_key: str | None, shown: _Shown
    ) -> Verdict:
        if other is None:
            return Verdict(kind=record.kind, id=record.id, outcome="new")
        if record.kind == "task":
            incoming_key = _project_of(record) or source_key
            existing_key = _project_of(other)
            if (
                existing_key is not None
                and incoming_key is not None
                and existing_key != incoming_key
            ):
                return _clash(record, {(other.kind, other.id): other}, "different_content", shown)
            if record.plan_id != other.plan_id and other.plan_id is not None:
                return _clash(record, {(other.kind, other.id): other}, "different_plan", shown)
            same = _without_project(record.document) == _without_project(other.document)
            if not same or record.evidence != other.evidence:
                return _clash(record, {(other.kind, other.id): other}, "different_content", shown)
            return Verdict(kind="task", id=record.id, outcome="unchanged")
        if record.document != other.document or record.members != other.members:
            return _clash(record, {(other.kind, other.id): other}, "different_content", shown)
        return Verdict(kind="plan", id=record.id, outcome="unchanged")


def _clash(
    record: StoreRecord,
    found: Mapping[tuple[RecordKind, str], StoreRecord],
    reason: ClashReason,
    shown: _Shown,
) -> Verdict:
    return Verdict(
        kind=record.kind,
        id=record.id,
        outcome="clash",
        reason=reason,
        incoming_project=shown.incoming(record),
        existing_project=shown.existing(found.get((record.kind, record.id))),
    )
