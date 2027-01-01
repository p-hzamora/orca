"""The plan store through the CLI: central location, standalone default, project layers."""

import os
from pathlib import Path

import pytest
from central_store_support import Central, central, install_user_workflows, plan_ids
from plan_cli_support import finish_task
from rename_support import call, request, write_workflows

from orca_planner.interfaces.cli.app import run

__all__ = ["central"]


def store_files(backend: str, home: Path) -> list[Path]:
    """What marks a plan store at `home` for the active backend."""
    if backend == "sqlite":
        return [home / "plans.sqlite3"]
    return [home / "plans" / "p1" / "plan.json"]


def write_project_layer(project: Path) -> None:
    """Write the shared steps and workflows into `<project>/.orca-planner`."""
    cwd = Path.cwd()
    os.chdir(project)
    try:
        write_workflows()
    finally:
        os.chdir(cwd)


@pytest.mark.parametrize("home_set", [True, False], ids=["home-set", "home-unset"])
def test_standalone_store_stays_in_the_project(
    cli_env: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    backend: str,
    home_set: bool,
) -> None:
    """Kind: guard. Design 1.6 (Acceptance 4): without `ORCA_PLANNER_CENTRAL` the plan store
    is `<project>/.orca-planner`, whether or not `ORCA_PLANNER_HOME` is set."""
    monkeypatch.delenv("ORCA_PLANNER_CENTRAL", raising=False)
    monkeypatch.setenv("XDG_CONFIG_HOME", str(cli_env / "xdg"))
    if not home_set:
        monkeypatch.delenv("ORCA_PLANNER_HOME")
    project = cli_env / "proj"
    project.mkdir()
    monkeypatch.chdir(project)

    call(capsys, "plan", "create", "p1", "--no-hitl", "--yes")

    assert all(path.exists() for path in store_files(backend, project / ".orca-planner"))
    assert not (cli_env / "home" / "plans").exists()
    assert not (cli_env / "home" / "plans.sqlite3").exists()


def test_central_plan_list_is_the_same_from_any_directory(
    central: Central, capsys: pytest.CaptureFixture[str]
) -> None:
    """Kind: new. Design 5.1 (Acceptance 1)."""
    first, second = central.root / "d1", central.root / "d2"
    first.mkdir()
    second.mkdir()
    os.chdir(first)
    call(capsys, "plan", "create", "p1", "--no-hitl", "--yes")
    outputs = []
    for folder in (first, second, central.root):
        os.chdir(folder)
        assert run(["plan", "list", "--json"]) == 0
        outputs.append(capsys.readouterr().out)

    assert outputs[0] == outputs[1] == outputs[2]
    assert '"p1"' in outputs[0]
    assert not (first / ".orca-planner").exists()
    assert not (second / ".orca-planner").exists()


def test_central_store_lays_out_in_the_orca_home_not_the_project(
    central: Central, capsys: pytest.CaptureFixture[str], backend: str
) -> None:
    """Kind: new. Design 1.4: plan, task and evidence live in `ORCA_PLANNER_HOME`."""
    (central.work / "requests").mkdir()
    install_user_workflows(central.home)
    call(capsys, "plan", "create", "p1", "--no-hitl", "--yes")
    call(
        capsys, "task", "create", "t1", request("t1"), "--plan", "p1",
        "--workflow", "standalone@1", "--yes",
    )  # fmt: skip
    finish_task(capsys, "t1")

    assert all(path.exists() for path in store_files(backend, central.home))
    assert (central.home / "tasks" / "t1" / "evidence").is_dir()
    assert not (central.work / ".orca-planner").exists()


@pytest.mark.parametrize("is_central", [False, True], ids=["standalone-guard", "central"])
def test_project_workflow_layer_resolves_from_the_project(
    cli_env: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    backend: str,
    is_central: bool,
) -> None:
    """Kind: guard for the workflow-layer half (not central), new for the central half.
    Design 1.7 (Acceptance 8): a task built from a project workflow, run from another folder,
    resolves it from the project and never touches the user workflow store; centrally the
    task lands in the plan store and the project folder holds no plan store."""
    project, work = cli_env / "P", cli_env / "work"
    (work / "requests").mkdir(parents=True)
    project.mkdir()
    write_project_layer(project)
    monkeypatch.chdir(work)
    monkeypatch.setenv("ORCA_PLANNER_PROJECT", str(project))
    if is_central:
        monkeypatch.setenv("ORCA_PLANNER_CENTRAL", "1")

    call(capsys, "plan", "create", "p1", "--no-hitl", "--yes")
    call(
        capsys, "task", "create", "t1", request("t1"), "--plan", "p1",
        "--workflow", "standalone@1", "--yes",
    )  # fmt: skip

    home = cli_env / "home"
    assert not (home / "workflows").exists()
    assert not (home / "steps").exists()
    if is_central:
        assert plan_ids(capsys) == ["p1"]
        assert all(path.exists() for path in store_files(backend, home))
        assert not (project / ".orca-planner" / "plans").exists()
        assert not (project / ".orca-planner" / "plans.sqlite3").exists()


def test_task_and_plan_ids_are_one_namespace_regardless_of_project(
    cli_env: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    backend: str,
) -> None:
    """Kind: guard. Design 3.7: creating an existing ID with other inputs, from another
    project, is refused (`task_exists`, `plan_exists`)."""
    store = cli_env / "shared" / ("plans.sqlite3" if backend == "sqlite" else "")
    monkeypatch.setenv("ORCA_PLANNER_STORE", str(store))
    first, second = cli_env / "A", cli_env / "B"
    for folder in (first, second):
        (folder / "requests").mkdir(parents=True)
    monkeypatch.chdir(first)
    monkeypatch.setenv("ORCA_PLANNER_PROJECT", str(first))
    call(capsys, "plan", "create", "p1", "--no-hitl", "--yes")
    call(capsys, "task", "create", "t1", request("t1"), "--plan", "p1", "--yes")

    monkeypatch.chdir(second)
    monkeypatch.setenv("ORCA_PLANNER_PROJECT", str(second))
    other = Path("requests/other.md")
    other.write_text("Build something else.")

    task = call(capsys, "task", "create", "t1", str(other), "--plan", "p1", "--yes", code=1)
    plan = call(capsys, "plan", "create", "p1", "--hitl", "--yes", code=1)

    assert (task["code"], plan["code"]) == ("task_exists", "plan_exists")


def test_workflow_home_keeps_the_workflow_store_when_plans_move(
    central: Central,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """Kind: new. ORCA_PLANNER_WORKFLOW_HOME keeps the user workflow store when the plans
    live in another ORCA_PLANNER_HOME, so choosing a store folder never hides workflows."""
    library, plans = central.root / "library", central.root / "plans-elsewhere"
    install_user_workflows(library)
    monkeypatch.setenv("ORCA_PLANNER_HOME", str(plans))
    monkeypatch.setenv("ORCA_PLANNER_WORKFLOW_HOME", str(library))

    listed = call(capsys, "workflow", "list")["workflows"]
    call(capsys, "plan", "create", "p1", "--no-hitl", "--yes")

    assert listed
    assert plan_ids(capsys) == ["p1"]
    assert not (library / "plans").exists()
    assert not (plans / "workflows").exists()
