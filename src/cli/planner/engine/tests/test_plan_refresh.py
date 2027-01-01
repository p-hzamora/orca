"""Edits made in place reach a plan only through `plan refresh`, and never the work that ran."""

import json
from pathlib import Path
from typing import Any

import pytest

from orca_planner.interfaces.cli.app import run

STEP = """id: {id}
kind: task
description: {id}.
inputs: [{needs}]
outputs: [{gives}]
prompt: Old {id}.
done_when: [done]
"""
FLOW = """id: ship
description: Build, then check.
diagram: |
  flowchart TD
    build[Build] --> check[Check]
nodes:
  build: {uses: build@1}
  check: {uses: check@1}
"""


@pytest.fixture(autouse=True)
def stock(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("ORCA_PLANNER_HOME", str(tmp_path / "home"))
    monkeypatch.chdir(tmp_path)
    Path("r.md").write_text("Do it.")
    save(capsys, "build", STEP.format(id="build", needs="", gives="code"), "create")
    save(capsys, "check", STEP.format(id="check", needs="code", gives="report"), "create")
    save(capsys, "ship", FLOW, "create", "workflow")
    call(capsys, "plan", "create", "p", "--name", "P", "--no-hitl", "--yes")
    for task in ("started", "waiting"):
        call(capsys, "task", "create", task, "r.md", "--plan", "p", "--workflow", "ship", "--yes")
    call(capsys, "step", "claim", "started", "build", "b-1", "--worker", "w", "--yes")
    call(
        capsys, "step", "complete", "started", "build", "b-1", "--output", "code=x", "--check",
        "1=ok", "--yes",
    )  # fmt: skip


def call(capsys: pytest.CaptureFixture[str], *args: str, code: int = 0) -> dict[str, Any]:
    assert run([*args, "--json"]) == code
    body = json.loads(capsys.readouterr().out)
    result: dict[str, Any] = body["result"] if code == 0 else body["error"]
    return result


def save(
    capsys: pytest.CaptureFixture[str],
    item: str,
    text: str,
    verb: str = "edit",
    kind: str = "step-definition",
    *flags: str,
) -> dict[str, Any]:
    Path("item.yaml").write_text(text)
    return call(capsys, kind, verb, item, "--from", "item.yaml", *flags, "--yes")


def prompts(capsys: pytest.CaptureFixture[str], task: str) -> dict[str, str]:
    steps = call(capsys, "task", "show", task)["steps"]
    return {key: step["spec"]["instructions"].strip() for key, step in steps.items()}


def test_a_refresh_changes_only_what_has_not_run(capsys: pytest.CaptureFixture[str]) -> None:
    call(capsys, "step", "agent", "waiting", "check", "--model", "claude-opus-5-5", "--yes")
    for step, needs, gives in (("build", "", "code"), ("check", "code", "report")):
        text = STEP.format(id=step, needs=needs, gives=gives).replace("Old", "New")
        assert save(capsys, step, text)["outcome"] == "saved"
    old = {"build": "Old build.", "check": "Old check."}
    assert (prompts(capsys, "started"), prompts(capsys, "waiting")) == (old, old)

    preview = call(capsys, "plan", "refresh", "p", "--preview")
    assert preview["outcome"] == "preview"
    assert prompts(capsys, "waiting") == old
    started, waiting = call(capsys, "plan", "refresh", "p", "--yes")["tasks"]
    assert (started["changed"], started["kept"]) == (["check"], ["build"])
    assert waiting["changed"] == ["build", "check"]
    assert prompts(capsys, "started") == {"build": "Old build.", "check": "New check."}
    assert prompts(capsys, "waiting") == {"build": "New build.", "check": "New check."}
    done = call(capsys, "task", "show", "started")["steps"]["build"]
    assert done["status"] == "completed"
    chosen = call(capsys, "task", "show", "waiting")["steps"]["check"]["worker"]
    assert chosen["model"] == "claude-opus-5-5"
    assert call(capsys, "plan", "refresh", "p", "--yes")["outcome"] == "unchanged"


def test_a_new_graph_skips_the_task_that_started(capsys: pytest.CaptureFixture[str]) -> None:
    text = FLOW.replace("check[Check]", "check[Check] --> again[Again]")
    save(capsys, "ship", text + "  again: {uses: check@1}\n", "edit", "workflow")
    started, waiting = call(capsys, "plan", "refresh", "p", "--yes")["tasks"]
    assert (started["outcome"], waiting["outcome"]) == ("skipped", "updated")
    assert list(prompts(capsys, "started")) == ["build", "check"]
    assert list(prompts(capsys, "waiting")) == ["build", "check", "again"]


def test_an_edit_that_breaks_a_workflow_is_refused(capsys: pytest.CaptureFixture[str]) -> None:
    path = Path(".orca-planner/steps/build@1.yaml")
    before = path.read_text()
    text = STEP.format(id="build", needs="", gives="binary")
    Path("item.yaml").write_text(text)
    edit = ("step-definition", "edit", "build", "--from", "item.yaml")
    error = call(capsys, *edit, "--yes", code=1)
    assert error["code"] == "breaks_workflows"
    assert list(error["metadata"]["workflows"]) == ["ship@1"]
    assert path.read_text() == before


def test_a_new_workflow_version_keeps_the_old_steps(capsys: pytest.CaptureFixture[str]) -> None:
    call(capsys, "step-definition", "share", "check", "--yes")
    saved = save(capsys, "ship", FLOW, "edit", "workflow", "--new-version")
    nodes = saved["workflow"]["nodes"]
    assert (nodes["build"]["uses"], nodes["check"]["uses"]) == ("build@2", "check@1")
    text = STEP.format(id="build", needs="", gives="code").replace("Old", "New")
    save(capsys, "build", text)
    assert "Old build." in Path(".orca-planner/steps/build@1.yaml").read_text()
