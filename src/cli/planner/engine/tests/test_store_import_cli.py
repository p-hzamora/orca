"""`store import`: moving per-project stores into the central store, and what clashes do."""

import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pytest
from central_store_support import (
    Central,
    central,
    edit_task_document,
    files_of,
    invoke,
    legacy_store,
    lock_down,
    plan_ids,
    task_ids,
    tree_hash,
    unlock,
)
from rename_support import call

__all__ = ["central"]

SOURCE_BACKENDS = pytest.mark.parametrize("source_backend", ["file", "sqlite"])


@dataclass
class Sources:
    """Two projects with legacy stores, and the central target."""

    a: Path
    b: Path
    a_store: Path
    b_store: Path
    target: Path


def build(
    capsys: pytest.CaptureFixture[str],
    env: Central,
    source_backend: str,
    a_plans: dict[str, Any],
    b_plans: dict[str, Any],
    finished: tuple[str, ...] = (),
) -> Sources:
    a, b = env.root / "A", env.root / "B"
    return Sources(
        a=a,
        b=b,
        a_store=legacy_store(capsys, a, source_backend, a_plans, finished),
        b_store=legacy_store(capsys, b, source_backend, b_plans),
        target=env.home,
    )


def import_ok(capsys: pytest.CaptureFixture[str], source: Path, *more: str) -> dict[str, Any]:
    status, out = invoke(capsys, "store", "import", "--from", str(source), "--yes", *more)
    assert status == 0, out
    return out["result"]  # type: ignore[no-any-return]


def project_of(capsys: pytest.CaptureFixture[str], task: str) -> str | None:
    return call(capsys, "task", "show", task).get("project")  # type: ignore[no-any-return]


@SOURCE_BACKENDS
def test_import_moves_every_record_and_leaves_the_sources_untouched(
    central: Central, capsys: pytest.CaptureFixture[str], source_backend: str
) -> None:
    """Kind: new. Design 2.1 (and 4.6 spelling): plans, tasks, evidence and events arrive
    in the central store with the project of their source; the sources are not modified."""
    sources = build(
        capsys, central, source_backend, {"pa": ["ta1", "ta2"]}, {"pb": ["tb1"]}, ("ta1",)
    )
    before = tree_hash(sources.a_store), tree_hash(sources.b_store)

    first = import_ok(capsys, sources.a)
    import_ok(capsys, sources.b_store)

    assert plan_ids(capsys) == ["pa", "pb"]
    assert task_ids(capsys) == ["ta1", "ta2", "tb1"]
    assert [project_of(capsys, t) for t in ("ta1", "ta2", "tb1")] == [
        str(sources.a),
        str(sources.a),
        str(sources.b),
    ]
    assert first["events"] > 0
    assert files_of(central.home / "tasks" / "ta1" / "evidence") == files_of(
        sources.a_store / "tasks" / "ta1" / "evidence"
    )
    assert (tree_hash(sources.a_store), tree_hash(sources.b_store)) == before


@SOURCE_BACKENDS
def test_import_twice_changes_nothing(
    central: Central, capsys: pytest.CaptureFixture[str], source_backend: str
) -> None:
    """Kind: new. Design 2.2."""
    sources = build(capsys, central, source_backend, {"pa": ["ta1", "ta2"]}, {"pb": ["tb1"]})
    import_ok(capsys, sources.a)
    imported = tree_hash(central.home)

    again = import_ok(capsys, sources.a)

    assert (again["plans_new"], again["tasks_new"]) == (0, 0)
    assert (again["plans_unchanged"], again["tasks_unchanged"]) == (1, 2)
    assert tree_hash(central.home) == imported


def test_import_without_yes_only_previews(
    central: Central, capsys: pytest.CaptureFixture[str]
) -> None:
    """Kind: new. Design 2.3: exit 2 with what would be imported, nothing written."""
    sources = build(capsys, central, "file", {"pa": ["ta1", "ta2"]}, {"pb": ["tb1"]})
    before = tree_hash(sources.a_store)

    status, out = invoke(capsys, "store", "import", "--from", str(sources.a))

    assert status == 2, out
    assert out["error"]["metadata"]["plans_new"] == 1
    assert out["error"]["metadata"]["tasks_new"] == 2
    assert tree_hash(central.home) == {}
    assert tree_hash(sources.a_store) == before


def test_import_keeps_a_project_a_task_already_has(
    central: Central, capsys: pytest.CaptureFixture[str], backend: str
) -> None:
    """Kind: new. Design 2.4: only a task without a project takes the source's."""
    sources = build(capsys, central, backend, {"pa": ["ta1", "ta2"]}, {"pb": ["tb1"]})
    elsewhere = {"key": "/other/place", "display": "/other/place"}
    edit_task_document(
        backend, sources.a_store, "ta1", lambda document: document.update(project=elsewhere)
    )

    import_ok(capsys, sources.a)

    assert (project_of(capsys, "ta1"), project_of(capsys, "ta2")) == (
        "/other/place",
        str(sources.a),
    )


@pytest.mark.skipif(sys.platform == "win32" or os.geteuid() == 0, reason="needs POSIX permissions")
@SOURCE_BACKENDS
def test_import_reads_a_read_only_source(
    central: Central, capsys: pytest.CaptureFixture[str], source_backend: str
) -> None:
    """Kind: new. Design 2.7: the source is never opened for writing."""
    sources = build(capsys, central, source_backend, {"pa": ["ta1"]}, {"pb": ["tb1"]})
    locked = lock_down(sources.a_store)
    try:
        result = import_ok(capsys, sources.a)
    finally:
        unlock(locked)

    assert result["tasks_new"] == 1


CLASHES = [
    pytest.param(
        {"shared": {"sa1": "Build a."}},
        {"shared": {"sb1": "Build b."}},
        {"kind": "plan", "id": "shared"},
        id="plan-id-different-content",
    ),
    pytest.param(
        {"pa": {"t1": "Build a."}},
        {"pb": {"t1": "Build b."}},
        {"kind": "task", "id": "t1"},
        id="task-id-in-another-plan",
    ),
]


@pytest.mark.parametrize(("a_plans", "b_plans", "clash"), CLASHES)
def test_import_refuses_an_id_clash_and_writes_nothing(
    central: Central,
    capsys: pytest.CaptureFixture[str],
    backend: str,
    a_plans: dict[str, Any],
    b_plans: dict[str, Any],
    clash: dict[str, str],
) -> None:
    """Kind: new. Design 3.2 and 3.3 (Acceptance 7): `store_clash` names the record, both
    projects, and the target is byte-identical afterwards; a clashing task never brings its plan."""
    sources = build(capsys, central, backend, a_plans, b_plans)
    import_ok(capsys, sources.a)
    imported, plans = tree_hash(central.home), plan_ids(capsys)

    status, out = invoke(capsys, "store", "import", "--from", str(sources.b), "--yes")

    assert status == 1, out
    assert out["error"]["code"] == "store_clash"
    wanted = clash | {"source_project": str(sources.b), "existing_project": str(sources.a)}
    clashes = out["error"]["metadata"]["clashes"]
    assert any(wanted.items() <= found.items() for found in clashes), clashes
    assert tree_hash(central.home) == imported
    assert plan_ids(capsys) == plans


def test_import_skip_clashes_imports_the_rest_and_never_overwrites(
    central: Central, capsys: pytest.CaptureFixture[str], backend: str
) -> None:
    """Kind: new. Design 3.5 and 3.6: the clashing plan and its tasks stay as they were,
    the other plans arrive, and no record is renamed."""
    sources = build(
        capsys,
        central,
        backend,
        {"shared": {"sa1": "Build a."}},
        {"shared": {"sb1": "Build b."}, "pb2": {"tb2": "Build b2."}},
    )
    import_ok(capsys, sources.a)

    result = import_ok(capsys, sources.b, "--skip-clashes")

    assert result["skipped"] >= 1
    assert plan_ids(capsys) == ["pb2", "shared"]
    assert task_ids(capsys) == ["sa1", "tb2"]
    assert call(capsys, "task", "show", "sb1", code=1)["code"] == "unknown_task"


def test_import_same_store_under_two_spellings_is_not_a_clash(
    central: Central, capsys: pytest.CaptureFixture[str], backend: str
) -> None:
    """Kind: new. Design 3.4 and 4.6: a trailing separator and the `.orca-planner` spelling of
    one source are the same records; the project keeps the user's spelling."""
    sources = build(capsys, central, backend, {"pa": ["ta1", "ta2"]}, {"pb": ["tb1"]})

    import_ok(capsys, Path(f"{sources.a}{os.sep}"))
    again = import_ok(capsys, sources.a_store)

    assert (again["plans_new"], again["tasks_new"]) == (0, 0)
    assert (again["plans_unchanged"], again["tasks_unchanged"]) == (1, 2)
    assert project_of(capsys, "ta1") == str(sources.a)
