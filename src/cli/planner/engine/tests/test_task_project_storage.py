"""The project of a task: old stores stay readable, new tasks round-trip with their project."""

import os
from pathlib import Path

import pytest
from central_store_support import Central, central, legacy_store, read_task_document
from rename_support import call

__all__ = ["central"]


def test_store_without_projects_reads_and_rewrites_without_a_project(
    cli_env: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    backend: str,
) -> None:
    """Kind: guard. Design 2.5 (Acceptance 6): a store written before tasks had a project is
    read in place, and a task saved again keeps no project."""
    store = legacy_store(capsys, cli_env / "A", backend, {"pa": ["ta1"]})
    monkeypatch.setenv(
        "ORCA_PLANNER_STORE", str(store / "plans.sqlite3" if backend == "sqlite" else store)
    )
    monkeypatch.chdir(cli_env / "A")

    listed = call(capsys, "plan", "list")["plans"]
    shown = call(capsys, "task", "show", "ta1")
    Path("new.md").write_text("A different request.")
    call(capsys, "task", "edit", "ta1", "--request", "new.md", "--yes")

    assert [p["plan_id"] for p in listed] == ["pa"]
    assert shown.get("project") is None
    assert read_task_document(backend, store, "ta1").get("project") is None
    assert call(capsys, "task", "show", "ta1")["request"] == "A different request."


def test_plan_with_tasks_of_two_projects_round_trips(
    central: Central,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    backend: str,
) -> None:
    """Kind: new. Design 2.6 (Acceptance 5): each task is stored with the project it was
    created in, in plan order, as `{key, display}`."""
    first, second = central.root / "A", central.root / "B"
    for folder in (first, second):
        (folder / "requests").mkdir(parents=True)
    os.chdir(first)
    call(capsys, "plan", "create", "p", "--no-hitl", "--yes")
    (first / "requests" / "ta.md").write_text("Build ta.")
    call(capsys, "task", "create", "ta", "requests/ta.md", "--plan", "p", "--yes")
    os.chdir(second)
    (second / "requests" / "tb.md").write_text("Build tb.")
    call(capsys, "task", "create", "tb", "requests/tb.md", "--plan", "p", "--yes")

    assert call(capsys, "plan", "show", "p")["order"] == ["ta", "tb"]
    assert call(capsys, "task", "show", "ta")["project"] == str(first)
    assert call(capsys, "task", "show", "tb")["project"] == str(second)
    stored = read_task_document(backend, central.home, "tb")
    assert stored["project"] == {"key": str(second), "display": str(second)}
