"""`StoreImportPlanner.classify`: new / unchanged / clash for plans and tasks (pure)."""

from collections.abc import Callable
from typing import Any

import pytest

PLANNING = "orca_planner.bounded_context.planning"


def planner() -> Any:
    import importlib

    return importlib.import_module(f"{PLANNING}.domain.services.store_import")


def project_key_for(flavour: str) -> Callable[[str], str]:
    import importlib

    ref = importlib.import_module(f"{PLANNING}.domain.entities.project_ref").ProjectRef
    return lambda text: str(ref.from_text(text, flavour).key)


def project_doc(text: str | None, flavour: str) -> dict[str, str] | None:
    if text is None:
        return None
    import importlib

    ref = importlib.import_module(f"{PLANNING}.domain.entities.project_ref").ProjectRef
    parsed = ref.from_text(text, flavour)
    return {"key": parsed.key, "display": parsed.display}


def task_doc(task_id: str, title: str = "t", project: Any = None) -> dict[str, Any]:
    return {"id": task_id, "title": title, "project": project}


def test_classify_decides_each_record_and_propagates_clashes() -> None:
    """Kind: new. Design 3.1: absent, identical (any key order), different content,
    different plan, evidence hash, and clashes that spread between a plan and its tasks."""
    store = planner()
    task, plan, evidence = store.StoreRecord, store.StoreRecord, store.EvidenceHash

    def t(task_id: str, plan_id: str, title: str = "t", **more: Any) -> Any:
        return task(
            kind="task", id=task_id, document=task_doc(task_id, title), plan_id=plan_id, **more
        )

    def p(plan_id: str, *members: str, note: str = "") -> Any:
        return plan(
            kind="plan", id=plan_id, document={"id": plan_id, "note": note}, members=members
        )

    existing = [
        p("same", "ts"), t("ts", "same"),
        p("diff", "td"), t("td", "diff", "x"),
        p("old", "tx"), t("tx", "old"),
        p("pc", "tok"), t("tok", "pc"),
        p("pe", "te"), t("te", "pe", evidence=(evidence("a.md", "aa"),)),
    ]  # fmt: skip
    reordered = task(
        kind="task",
        id="ts",
        document={"project": None, "title": "t", "id": "ts"},
        plan_id="same",
    )
    incoming = [
        p("fresh"),
        p("same", "ts"), reordered,
        p("diff", "td"), t("td", "diff", "y"),
        p("other", "tx"), t("tx", "other"),
        p("pc", "tok", note="changed"), t("tok", "pc"),
        p("pe", "te"), t("te", "pe", evidence=(evidence("a.md", "bb"),)),
    ]  # fmt: skip

    verdicts = store.StoreImportPlanner.classify(
        incoming, existing, lambda text: text, source_project=None
    )

    assert [(v.kind, v.id) for v in verdicts] == [(r.kind, r.id) for r in incoming]
    assert {(v.kind, v.id): (v.outcome, v.reason) for v in verdicts} == {
        ("plan", "fresh"): ("new", None),
        ("plan", "same"): ("unchanged", None),
        ("task", "ts"): ("unchanged", None),
        ("plan", "diff"): ("clash", "member_clash"),
        ("task", "td"): ("clash", "different_content"),
        ("plan", "other"): ("clash", "member_clash"),
        ("task", "tx"): ("clash", "different_plan"),
        ("plan", "pc"): ("clash", "different_content"),
        ("task", "tok"): ("clash", "plan_clash"),
        ("plan", "pe"): ("clash", "member_clash"),
        ("task", "te"): ("clash", "different_content"),
    }


@pytest.mark.parametrize(
    ("flavour", "incoming", "existing", "source", "outcome"),
    [
        ("windows", r"C:\Users\A\proj", "c:/users/a/proj/", None, "unchanged"),
        ("macos", "/Users/Me/x", "/users/me/x", None, "unchanged"),
        ("posix", "/Users/Me/x", "/users/me/x", None, "clash"),
        ("posix", None, "/home/a/x", "/home/a/x/", "unchanged"),
        ("posix", None, "/home/a/x", "/home/b/x", "clash"),
    ],
    ids=["windows-spellings", "macos-case", "posix-case", "null-is-source", "null-other-source"],
)
def test_classify_compares_task_projects_by_canonical_key(
    flavour: str, incoming: str | None, existing: str, source: str | None, outcome: str
) -> None:
    """Kind: new. Design 4.5 (and the null-project rule of 3.1)."""
    store = planner()
    key = project_key_for(flavour)

    def records(project_text: str | None) -> list[Any]:
        doc = task_doc("t1", project=project_doc(project_text, flavour))
        return [
            store.StoreRecord(kind="plan", id="p", document={"id": "p"}, members=("t1",)),
            store.StoreRecord(kind="task", id="t1", document=doc, plan_id="p"),
        ]

    verdicts = store.StoreImportPlanner.classify(
        records(incoming), records(existing), key, source_project=source
    )

    assert {v.id: v.outcome for v in verdicts if v.kind == "task"} == {"t1": outcome}
