"""`parallel_tasks`: tasks that write the same files run together, each in its own worktree."""

import subprocess
from pathlib import Path
from typing import Any

import pytest
from plan_cli_support import store_path
from rename_support import call, complete_step, request
from rename_support import isolated as isolated  # noqa: F401  (fixture)

STEP = """id: {id}
version: 1
kind: task
description: {id}.
{inputs}outputs: [{output}]
writes: [src/**]
prompt: Do it.
done_when: [done]
"""
FLOW = """id: {id}
version: 1
status: draft
description: {id}.
diagram: |
  flowchart TD
    one[One]
nodes:
  one: {{uses: {id}@1}}
"""


@pytest.fixture(autouse=True)
def definitions(isolated: Path) -> None:  # noqa: F811
    store = Path(".orca-planner")
    for folder in ("steps", "workflows"):
        (store / folder).mkdir(parents=True, exist_ok=True)
    for name, inputs, output in (("edit", "", "edited"), ("follow", "inputs: [edited]\n", "end")):
        (store / "steps" / f"{name}@1.yaml").write_text(
            STEP.format(id=name, inputs=inputs, output=output)
        )
        flow = FLOW.format(id=name)
        if inputs:
            flow = flow.replace("diagram:", "inputs: [edited]\ndiagram:")
        (store / "workflows" / f"{name}@1.yaml").write_text(flow)


def plan(capsys: pytest.CaptureFixture[str], *flags: str) -> None:
    """Tasks `a` and `b` write the same files with no link; `c` takes `a`'s output."""
    call(capsys, "plan", "create", "p", "--no-hitl", *flags, "--yes")
    for task, extra in (("a", ()), ("b", ()), ("c", ("--takes", "a:edited"))):
        flow = "follow" if extra else "edit"
        call(capsys, "task", "create", task, request(task), "--plan", "p", "--workflow", flow,
             *extra, "--yes")  # fmt: skip


def claim(capsys: pytest.CaptureFixture[str], task: str, code: int = 0) -> Any:
    return call(capsys, "step", "claim", task, "one", f"{task}-1", "--worker", "w", "--yes",
                code=code)  # fmt: skip


def checkout(monkeypatch: pytest.MonkeyPatch, root: Path, name: str, backend: str) -> None:
    """Work from another checkout, on the same plan store."""
    monkeypatch.setenv("ORCA_PLANNER_STORE", str(root / store_path(backend)))
    folder = root / name / "src"
    folder.mkdir(parents=True)
    subprocess.run(["git", "init", "-q", str(folder.parent)], check=True)
    monkeypatch.chdir(folder)


def test_the_setting_lifts_the_write_order_but_never_a_link(
    capsys: pytest.CaptureFixture[str],
) -> None:
    plan(capsys)
    shown = call(capsys, "plan", "show", "p")
    assert shown["parallel_tasks"] is False
    assert shown["ready"] == ["a:one"]
    assert shown["blocked"]["b:one"] == ["a:one"]

    call(capsys, "plan", "edit", "p", "--parallel-tasks", "--yes")
    shown = call(capsys, "plan", "show", "p")
    assert shown["parallel_tasks"] is True
    assert shown["ready"] == ["a:one", "b:one"]
    assert shown["blocked"] == {"c:one": ["a:one"]}
    again = call(capsys, "plan", "edit", "p", "--parallel-tasks", "--yes")
    assert again["outcome"] == "unchanged"


def test_overlapping_tasks_run_together_only_from_separate_checkouts(
    capsys: pytest.CaptureFixture[str],
    isolated: Path,  # noqa: F811
    monkeypatch: pytest.MonkeyPatch,
    backend: str,
) -> None:
    plan(capsys, "--parallel-tasks")
    checkout(monkeypatch, isolated, "first", backend)
    claim(capsys, "a")
    monkeypatch.chdir(isolated / "first")
    error = claim(capsys, "b", code=1)
    assert error["code"] == "workflow_gate"
    assert error["metadata"]["waiting_for"] == ["a:one"]
    assert call(capsys, "task", "show", "b")["steps"]["one"]["status"] == "pending"

    checkout(monkeypatch, isolated, "second", backend)
    claim(capsys, "b")


def test_a_finished_task_frees_the_checkout(
    capsys: pytest.CaptureFixture[str],
    isolated: Path,  # noqa: F811
) -> None:
    plan(capsys, "--parallel-tasks")
    complete_step(capsys, "a", "one", "a-1")
    claim(capsys, "b")


@pytest.mark.parametrize(("value", "code"), [("true", 0), ("maybe", 1)])
def test_a_plan_file_carries_the_setting(
    capsys: pytest.CaptureFixture[str], value: str, code: int
) -> None:
    request("a")
    Path("plan.yaml").write_text(
        f"id: p\nhitl: false\nparallel_tasks: {value}\n"
        f"tasks:\n  a: {{request: {request('a')}, workflow: edit@1}}\n"
    )
    result = call(capsys, "plan", "compile", "plan.yaml", "--yes", code=code)
    assert (
        (result["parallel_tasks"] is True) if code == 0 else (result["code"] == "invalid_plan_file")
    )
