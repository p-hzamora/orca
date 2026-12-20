"""Shared helpers for the central-plan-store tests.

Everything is driven through the public CLI with `--json`, in process, so a helper works on
both storage backends (autouse `backend` fixture in `conftest.py`). Nothing here imports a
proposed `orca_planner` name: a missing feature fails the test that needs it.
"""

import hashlib
import json
import os
import shutil
import sqlite3
import stat
import sys
from collections.abc import Callable, Iterator, Mapping, Sequence
from contextlib import closing, contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pytest
from plan_cli_support import finish_task
from rename_support import call, write_workflows

from orca_planner.interfaces.cli.app import run

PROJECT_ENV = (
    "ORCA_PLANNER_STORE",
    "ORCA_PLANNER_PROJECT",
    "ORCA_PLANNER_ENV_FILE",
    "ORCA_PLANNER_CENTRAL",
)

CWD_ORCA_LOGGER = """\
import json, os, sys

args = sys.argv[1:]
stdin = sys.stdin.read() if "worker-start" in args else ""
with open(os.environ["FAKE_ORCA_LOG"], "a") as log:
    log.write(json.dumps({"argv": args, "cwd": os.getcwd(), "stdin": stdin}) + "\\n")
print(json.dumps({"ok": True, "result": {
    "taskId": "task_1", "dispatchId": "ctx_1", "workspace": "repo::/worktrees/w"}}))
"""


def tree_hash(path: Path) -> dict[str, str]:
    """sha256 of every file under `path` by relative path (a single file counts as one file)."""
    if not path.exists():
        return {}
    if path.is_file():
        return {path.name: hashlib.sha256(path.read_bytes()).hexdigest()}
    return {
        file.relative_to(path).as_posix(): hashlib.sha256(file.read_bytes()).hexdigest()
        for file in sorted(path.rglob("*"))
        if file.is_file()
    }


@contextmanager
def in_project(project_dir: Path, backend: str | None = None) -> Iterator[None]:
    """Run as a standalone invocation from `project_dir` (no store, central or project override)."""
    names = (*PROJECT_ENV, "ORCA_PLANNER_BACKEND")
    saved = {name: os.environ.get(name) for name in names}
    cwd = Path.cwd()
    for name in PROJECT_ENV:
        os.environ.pop(name, None)
    if backend is not None:
        os.environ["ORCA_PLANNER_BACKEND"] = backend
    os.chdir(project_dir)
    try:
        yield
    finally:
        os.chdir(cwd)
        for name, value in saved.items():
            if value is None:
                os.environ.pop(name, None)
            else:
                os.environ[name] = value


def edit_task_document(
    backend: str, store: Path, task_id: str, edit: Callable[[dict[str, Any]], object]
) -> None:
    """Rewrite one stored task document in place (`store` is the store folder)."""
    if backend == "file":
        path = store / "tasks" / task_id / "task.json"
        document = json.loads(path.read_text())
        edit(document)
        path.write_text(json.dumps(document, indent=2))
        return
    with closing(sqlite3.connect(store / "plans.sqlite3")) as conn, conn:
        row = conn.execute("SELECT document FROM tasks WHERE id = ?", (task_id,)).fetchone()
        document = json.loads(row[0])
        edit(document)
        conn.execute("UPDATE tasks SET document = ? WHERE id = ?", (json.dumps(document), task_id))


def read_task_document(backend: str, store: Path, task_id: str) -> dict[str, Any]:
    """The stored task document, as the backend keeps it."""
    captured: dict[str, Any] = {}
    edit_task_document(backend, store, task_id, lambda document: captured.update(document))
    return captured


def legacy_store(
    capsys: pytest.CaptureFixture[str],
    project_dir: Path,
    backend: str,
    plans: Mapping[str, Sequence[str] | Mapping[str, str]],
    finished: Sequence[str] = (),
) -> Path:
    """A per-project store built with the real CLI, as before the central store existed.

    `plans` maps a plan ID to its task IDs (or task ID -> request text). Tasks use the
    `standalone@1` workflow; those in `finished` get archived evidence. Task documents are
    stripped of any `project`, so the store looks like one written by an older release.
    Returns `<project_dir>/.orca-planner`.
    """
    project_dir.mkdir(parents=True, exist_ok=True)
    tasks_made: list[str] = []
    with in_project(project_dir, backend):
        Path("requests").mkdir(exist_ok=True)
        write_workflows()
        for plan_id, tasks in plans.items():
            call(capsys, "plan", "create", plan_id, "--no-hitl", "--yes")
            texts = tasks if isinstance(tasks, Mapping) else {t: f"Build {t}." for t in tasks}
            for task_id, text in texts.items():
                path = Path("requests") / f"{task_id}.md"
                path.write_text(text)
                call(
                    capsys, "task", "create", task_id, str(path), "--plan", plan_id,
                    "--workflow", "standalone@1", "--yes",
                )  # fmt: skip
                tasks_made.append(task_id)
        for task_id in finished:
            finish_task(capsys, task_id)
    store = project_dir / ".orca-planner"
    for task_id in tasks_made:
        edit_task_document(backend, store, task_id, lambda document: document.pop("project", None))
    return store


def invoke(capsys: pytest.CaptureFixture[str], *args: str) -> tuple[int, dict[str, Any]]:
    """Run a command with `--json`; return the exit status and the whole envelope."""
    status = run([*args, "--json"])
    return status, json.loads(capsys.readouterr().out)


def plan_ids(capsys: pytest.CaptureFixture[str]) -> list[str]:
    return sorted(p["plan_id"] for p in call(capsys, "plan", "list")["plans"])


def task_ids(capsys: pytest.CaptureFixture[str]) -> list[str]:
    return sorted(t["id"] for t in call(capsys, "task", "list")["tasks"])


def files_of(folder: Path) -> dict[str, bytes]:
    """Bytes of every file under `folder` by relative path."""
    return {
        p.relative_to(folder).as_posix(): p.read_bytes() for p in folder.rglob("*") if p.is_file()
    }


def install_user_workflows(home: Path) -> None:
    """Put the shared step definitions and workflows in the user workflow store `home`."""
    scratch = home.parent / "workflow-scratch"
    scratch.mkdir(parents=True, exist_ok=True)
    cwd = Path.cwd()
    os.chdir(scratch)
    try:
        write_workflows()
    finally:
        os.chdir(cwd)
    shutil.copytree(scratch / ".orca-planner", home, dirs_exist_ok=True)


def lock_down(folder: Path) -> list[Path]:
    """Remove write permission from `folder` and everything in it; returns what was changed."""
    changed = [folder, *folder.rglob("*")]
    for path in changed:
        path.chmod(path.stat().st_mode & ~(stat.S_IWUSR | stat.S_IWGRP | stat.S_IWOTH))
    return changed


def unlock(paths: Sequence[Path]) -> None:
    for path in paths:
        path.chmod(path.stat().st_mode | stat.S_IWUSR)


@dataclass(frozen=True)
class Central:
    """Central mode as the Orca bridge sets it: `ORCA_PLANNER_CENTRAL=1`, `ORCA_PLANNER_HOME`."""

    root: Path
    home: Path
    work: Path


@pytest.fixture
def central(cli_env: Path, monkeypatch: pytest.MonkeyPatch) -> Central:
    """Central mode, running from an empty working folder outside any project."""
    work = cli_env / "work"
    work.mkdir()
    monkeypatch.chdir(work)
    monkeypatch.setenv("ORCA_PLANNER_CENTRAL", "1")
    return Central(root=cli_env, home=cli_env / "home", work=work)


@pytest.fixture
def fake_orca(cli_env: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A fake `orca` executable logging argv, cwd and stdin of each call; returns the log path."""
    script = cli_env / "fake-orca"
    script.write_text(f"#!{sys.executable}\n{CWD_ORCA_LOGGER}")
    script.chmod(script.stat().st_mode | stat.S_IXUSR)
    log = cli_env / "fake-orca.log"
    monkeypatch.setenv("ORCA_CLI_COMMAND", str(script))
    monkeypatch.setenv("ORCA_TERMINAL_HANDLE", "term_test")
    monkeypatch.setenv("FAKE_ORCA_LOG", str(log))
    return log


__all__ = [
    "Central",
    "central",
    "edit_task_document",
    "fake_orca",
    "files_of",
    "in_project",
    "install_user_workflows",
    "invoke",
    "legacy_store",
    "lock_down",
    "plan_ids",
    "read_task_document",
    "task_ids",
    "tree_hash",
    "unlock",
]
