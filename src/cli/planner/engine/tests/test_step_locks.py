"""Locks on the files of a worktree that several steps share: a broken one loses work."""

import json
import os
import subprocess
import sys
from typing import Any

import pytest
from test_parallelism import call, definition, finish, manual
from test_parallelism import isolate as isolate  # noqa: F401  (fixture)


def running(capsys: pytest.CaptureFixture[str], *steps: dict[str, Any]) -> None:
    manual(capsys, *steps)
    for step in steps:
        call(
            capsys, "step", "claim", "csv", step["id"], f"{step['id']}-1", "--worker", "w", "--yes"
        )


def lock(capsys: pytest.CaptureFixture[str], step: str, *paths: str, code: int = 0) -> Any:
    return call(capsys, "step", "lock", "csv", step, f"{step}-1", *paths, "--yes", code=code)


def held(capsys: pytest.CaptureFixture[str]) -> list[tuple[str, str]]:
    return [(x["path"], x["step"]) for x in call(capsys, "step", "locks", "csv")["locks"]]


@pytest.mark.parametrize("backend", ["file", "sqlite"])
def test_one_of_many_processes_gets_the_lock(
    capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch, backend: str
) -> None:
    monkeypatch.setenv("ORCA_PLANNER_BACKEND", backend)
    names = [f"s{i}" for i in range(6)]
    running(capsys, *(definition(n, writes=["src/**"]) for n in names))
    code = (
        "import sys; from orca_planner.interfaces.cli.app import run; sys.exit(run(sys.argv[1:]))"
    )
    racers = [
        subprocess.Popen(
            [sys.executable, "-c", code, "step", "lock", "csv", n, f"{n}-1",
             f"src/{n}.py", "src/shared.py", "--yes", "--json"],
            stdout=subprocess.PIPE, env=os.environ.copy(),
        )
        for n in names
    ]  # fmt: skip
    replies = [json.loads(r.communicate(timeout=60)[0]) for r in racers]
    winners = [n for n, reply in zip(names, replies, strict=True) if reply["ok"]]
    assert len(winners) == 1
    assert {r["error"]["code"] for r in replies if not r["ok"]} == {"paths_locked"}
    # All or nothing: a loser keeps none of the paths it could have had.
    assert held(capsys) == [(f"src/{winners[0]}.py", winners[0]), ("src/shared.py", winners[0])]


def test_a_step_never_waits_for_files_while_it_holds_some(
    capsys: pytest.CaptureFixture[str],
) -> None:
    running(capsys, definition("a"), definition("b"))
    lock(capsys, "a", "x.py")
    lock(capsys, "b", "y.py")
    assert lock(capsys, "a", "y.py", "--wait", "30", code=1)["code"] == "lock_wait_refused"
    # The commit lock is the exception, and its holder may wait for nothing.
    lock(capsys, "a", "@commit")
    assert lock(capsys, "b", "@commit", "--wait", "1", code=1)["code"] == "paths_locked"
    assert lock(capsys, "a", "y.py", "--wait", "30", code=1)["code"] == "lock_wait_refused"


def test_locks_end_with_the_attempt(capsys: pytest.CaptureFixture[str]) -> None:
    running(capsys, definition("a"), definition("b"), definition("c"))
    lock(capsys, "a", "x.py")
    lock(capsys, "b", "y.py")
    finish(capsys, "a")
    call(capsys, "step", "fail", "csv", "b", "b-1", "died", "--yes")
    assert held(capsys) == []
    lock(capsys, "c", ".")
    assert lock(capsys, "b", "y.py", code=1)["code"] == "workflow_gate"
    call(capsys, "step", "unlock", "csv", "c", "c-1", "--yes")
    assert held(capsys) == []


@pytest.mark.parametrize(
    ("holder", "wanted", "code"),
    [
        ("src/a.py", "src/b.py", None),
        ("src/a.py", "./src//a.py", "paths_locked"),
        ("src/a.py", "src\\a.py", "paths_locked"),
        ("src/a.py", "SRC/A.py", "paths_locked"),
        ("src/a.py", "src", "paths_locked"),
        ("src/a.py", ".", "paths_locked"),
        ("src/a.py", "@commit", None),
        ("src/a.py", "../src/a.py", "invalid_lock_path"),
        ("src/a.py", "/repo/src/a.py", "invalid_lock_path"),
        ("src/a.py", "C:/repo/src/a.py", "invalid_lock_path"),
    ],
)
def test_every_spelling_of_a_path_meets_its_lock(
    capsys: pytest.CaptureFixture[str], holder: str, wanted: str, code: str | None
) -> None:
    running(capsys, definition("a"), definition("b"))
    lock(capsys, "a", holder)
    reply = lock(capsys, "b", wanted, code=1 if code else 0)
    assert reply.get("code") == code


def test_a_step_locks_only_what_it_may_write(capsys: pytest.CaptureFixture[str]) -> None:
    running(capsys, definition("a", writes=["src/**"]))
    assert lock(capsys, "a", "docs/x.md", code=1)["code"] == "workflow_gate"
    lock(capsys, "a", "src/x.py")
