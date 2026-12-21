"""Dispatch runs each task in its own project, with that project's `[orca]` defaults."""

import json
import os
from pathlib import Path
from typing import Any

import pytest
from central_store_support import Central, central, fake_orca, install_user_workflows
from rename_support import call

__all__ = ["central", "fake_orca"]


def write_project(folder: Path, repo: str, model: str, placement: str = "child") -> None:
    (folder / ".orca-planner").mkdir(parents=True)
    (folder / ".orca-planner" / "config.toml").write_text(
        f'[orca]\nrepo = "id:{repo}"\nmodel = "{model}"\nplacement = "{placement}"\n'
    )
    (folder / "requests").mkdir()


def create_task(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    project: Path,
    task: str,
    workflow: str = "standalone",
) -> None:
    """Create `task` in plan `p` as an invocation of `project` (run from the working folder)."""
    monkeypatch.setenv("ORCA_PLANNER_PROJECT", str(project))
    request = project / "requests" / f"{task}.md"
    request.write_text(f"Build {task}.")
    call(
        capsys, "task", "create", task, str(request), "--plan", "p",
        "--workflow", f"{workflow}@1", "--yes",
    )  # fmt: skip


def dispatch(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    invoking: Path,
    task: str,
    step: str = "page",
) -> None:
    monkeypatch.setenv("ORCA_PLANNER_PROJECT", str(invoking))
    call(capsys, "orca", "dispatch", task, step, f"as-{task}", "--run", "run_1", "--yes")


def starts(log: Path) -> list[dict[str, Any]]:
    lines = [json.loads(line) for line in log.read_text().splitlines()]
    return [c for c in lines if "worker-start" in c["argv"]]


def option(argv: list[str], name: str) -> str:
    return argv[argv.index(name) + 1]


def test_each_task_of_a_plan_is_dispatched_in_its_own_project(
    central: Central,
    fake_orca: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """Kind: new. Design 5.2 (Acceptance 2): worker folder and `[orca]` repo and model come
    from the task's project, not from the project that runs `dispatch`."""
    a, b, c = central.root / "A", central.root / "B", central.root / "C"
    write_project(a, "RA", "claude-sonnet-5-5")
    write_project(b, "RB", "claude-haiku-4-5")
    write_project(c, "RC", "claude-opus-4-5")
    install_user_workflows(central.home)
    call(capsys, "plan", "create", "p", "--no-hitl", "--yes")
    create_task(monkeypatch, capsys, a, "ta")
    create_task(monkeypatch, capsys, b, "tb", "exclusive")

    dispatch(monkeypatch, capsys, c, "ta")
    dispatch(monkeypatch, capsys, c, "tb", "only")

    first, second = starts(fake_orca)
    assert (option(first["argv"], "--repo"), option(first["argv"], "--model")) == (
        "id:RA",
        "claude-sonnet-5-5",
    )
    assert (option(second["argv"], "--repo"), option(second["argv"], "--model")) == (
        "id:RB",
        "claude-haiku-4-5",
    )
    assert (first["cwd"], second["cwd"]) == (str(a), str(b))


def test_current_worker_is_refused_outside_the_tasks_project(
    central: Central,
    fake_orca: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """A `current` worker writes into the caller's checkout, so it must be the task's."""
    a, c = central.root / "A", central.root / "C"
    write_project(a, "RA", "claude-sonnet-5-5", "current")
    write_project(c, "RC", "claude-opus-4-5", "current")
    install_user_workflows(central.home)
    call(capsys, "plan", "create", "p", "--no-hitl", "--yes")
    create_task(monkeypatch, capsys, a, "ta")

    monkeypatch.chdir(c)
    command = ("orca", "dispatch", "ta", "page", "as-ta", "--run", "run_1", "--yes")
    error = call(capsys, *command, code=2)

    assert error["metadata"]["domain_code"] == "placement_outside_project"
    assert not fake_orca.exists() or starts(fake_orca) == []
    assert call(capsys, "task", "show", "ta")["steps"]["page"]["status"] == "pending"


def test_task_of_the_invoking_project_uses_its_defaults(
    cli_env: Path,
    fake_orca: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """Kind: guard. Design 5.2 (project-null half): a task created and dispatched by the same
    project runs with that project's defaults, in that project's folder."""
    project = cli_env / "C"
    write_project(project, "RC", "claude-opus-4-5")
    monkeypatch.delenv("ORCA_PLANNER_CENTRAL", raising=False)
    monkeypatch.chdir(project)
    install_user_workflows(cli_env / "home")
    call(capsys, "plan", "create", "p", "--no-hitl", "--yes")
    create_task(monkeypatch, capsys, project, "tc")

    dispatch(monkeypatch, capsys, project, "tc")

    (only,) = starts(fake_orca)
    assert (option(only["argv"], "--repo"), option(only["argv"], "--model")) == (
        "id:RC",
        "claude-opus-4-5",
    )
    assert only["cwd"] == str(project)
    assert os.getcwd() == str(project)
