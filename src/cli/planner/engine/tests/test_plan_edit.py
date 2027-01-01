"""`plan edit` and the plan name and description: acceptance criteria 1 to 11 of plan-edit-engine.

Everything runs through the public CLI with `--json` on the real stores of both backends
(autouse `backend` fixture). Refusals are compared with `snapshot()`, a hash of every store file
(and the SQLite dump), so "nothing changed" is checked on the bytes.
"""

from pathlib import Path
from typing import Any

import pytest
from plan_cli_support import (
    STORE,
    call,
    claim_step,
    compile_plan,
    error_text,
    finish_task,
    load_plan,
    make_plan,
    request,
    snapshot,
    write_request,
)
from plan_cli_support import project as project  # noqa: F401  (fixture)

GUIDES = Path(__file__).parents[3] / "skills" / "guides" / "orca-planner" / "references"
AGENT_CHOICE = """id: agent-choice
version: 1
status: draft
description: agent-choice.
diagram: |
  flowchart TD
    pick{Pick}
    pick -->|left| lhs[Left]
    pick -->|right| rhs[Right]
nodes:
  pick: {uses: pick@1, by: agent}
  lhs: {uses: one-step@1}
  rhs: {uses: one-step@1}
"""


def edit(capsys: pytest.CaptureFixture[str], *options: str, plan: str = "p", code: int = 0) -> Any:
    """`plan edit PLAN --yes` with the options; the result, or the error when `code != 0`."""
    return call(capsys, "plan", "edit", plan, *options, "--yes", code=code)


def plan_json_state() -> tuple[bytes, int] | None:
    """Bytes and mtime of the file backend's `plan.json` (`None` on SQLite)."""
    path = STORE / "plans" / "p" / "plan.json"
    return (path.read_bytes(), path.stat().st_mtime_ns) if path.is_file() else None


def hitl_of_members(backend: str, plan_id: str = "p") -> dict[str, bool]:
    _, tasks = load_plan(backend, plan_id)
    return {task_id: task.hitl for task_id, task in tasks.items()}


# ---------------------------------------------------------------------------- criteria 1, 2


def test_plan_create_stores_name_and_description(
    capsys: pytest.CaptureFixture[str], project: Path, backend: str
) -> None:
    """kind: new. Criterion 1: `plan create --name --description` stores both; `plan show` has both keys."""
    created = call(
        capsys, "plan", "create", "p", "--no-hitl", "--name", "Checkout", "--description",
        "Pay flow", "--yes",
    )  # fmt: skip
    assert (created["name"], created["description"]) == ("Checkout", "Pay flow")
    plan, _ = load_plan(backend, "p")
    assert (plan.name, plan.description) == ("Checkout", "Pay flow")
    shown = call(capsys, "plan", "show", "p")
    assert (shown["name"], shown["description"]) == ("Checkout", "Pay flow")


def test_plan_show_of_unnamed_plan_has_both_keys_empty(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. Criterion 1: a plan created without them shows `name` and `description` as ""."""
    make_plan(capsys, "p")
    shown = call(capsys, "plan", "show", "p")
    assert (shown["name"], shown["description"]) == ("", "")


def test_plan_list_items_carry_name_and_description(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. Criterion 2: every `plan list` item has `name` and `description`."""
    call(
        capsys, "plan", "create", "named", "--no-hitl", "--name", "N", "--description", "D", "--yes"
    )
    make_plan(capsys, "plain")
    items = {item["plan_id"]: item for item in call(capsys, "plan", "list")["plans"]}
    assert (items["named"]["name"], items["named"]["description"]) == ("N", "D")
    assert (items["plain"]["name"], items["plain"]["description"]) == ("", "")


# ------------------------------------------------------------------------ criteria 4, 5, 10


def test_edit_open_plan_saves_and_keeps_omitted_options(
    capsys: pytest.CaptureFixture[str], project: Path, backend: str
) -> None:
    """kind: new. Criteria 4, 5: edit succeeds; omitted options keep their value; the ID is the same."""
    call(capsys, "plan", "create", "p", "--hitl", "--name", "Old", "--description", "Keep", "--yes")
    saved = edit(capsys, "--name", "New")
    assert saved["outcome"] == "saved"
    assert (saved["id"], saved["name"], saved["description"], saved["hitl"]) == (
        "p", "New", "Keep", True,
    )  # fmt: skip
    plan, _ = load_plan(backend, "p")
    assert (plan.id, plan.name, plan.description, plan.hitl) == ("p", "New", "Keep", True)


def test_edit_empty_value_clears_the_field(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. `--description ""` clears the description and leaves the name."""
    call(capsys, "plan", "create", "p", "--no-hitl", "--name", "N", "--description", "D", "--yes")
    cleared = edit(capsys, "--description", "")
    assert (cleared["outcome"], cleared["name"], cleared["description"]) == ("saved", "N", "")


def test_edit_without_options_is_invalid_usage(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. Criterion 5: no option at all is `invalid_usage` (exit 2), nothing changes."""
    make_plan(capsys, "p")
    before = snapshot()
    error = edit(capsys, code=2)
    assert error["code"] == "invalid_usage"
    assert "Nothing to edit" in error["message"]
    assert snapshot() == before


def test_repeated_edit_reports_unchanged_and_writes_nothing(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. Criterion 10 (D6): the same edit twice: `saved`, then `unchanged` with no write."""
    make_plan(capsys, "p", {"a": "one"})
    assert edit(capsys, "--name", "X")["outcome"] == "saved"
    before, state = snapshot(), plan_json_state()
    assert edit(capsys, "--name", "X")["outcome"] == "unchanged"
    assert snapshot() == before
    assert plan_json_state() == state


# ------------------------------------------------------------------------------- D5: hitl


def test_hitl_change_reaches_every_task_and_keeps_the_rest(
    capsys: pytest.CaptureFixture[str], project: Path, backend: str
) -> None:
    """kind: new. D5, criterion 6: `--no-hitl` flips plan and tasks; id, text, tasks, links, open stay."""
    call(capsys, "plan", "create", "p", "--hitl", "--name", "N", "--description", "D", "--yes")
    for task, extra in (("a", []), ("b", ["--takes", "a:done_out"])):
        call(capsys, "task", "create", task, request(task), "--plan", "p",
             "--workflow", "one@1" if task == "a" else "takes-done@1", *extra, "--yes")  # fmt: skip
    before, _ = load_plan(backend, "p")
    assert hitl_of_members(backend) == {"a": True, "b": True}

    saved = edit(capsys, "--no-hitl")

    assert saved["outcome"] == "saved"
    plan, tasks = load_plan(backend, "p")
    assert plan.hitl is False
    assert (plan.id, plan.name, plan.description, plan.open) == ("p", "N", "D", True)
    assert plan.tasks == before.tasks == ("a", "b")
    assert plan.links == before.links and len(plan.links) == 1
    assert {task_id: task.hitl for task_id, task in tasks.items()} == {"a": False, "b": False}


def test_default_agents_are_kept_replaced_and_cleared(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    call(capsys, "plan", "create", "p", "--no-hitl", "--coordinator-model", "claude-opus-5-5",
         "--worker-model", "gpt-6-luna", "--worker-effort", "high", "--yes")  # fmt: skip
    (listed,) = call(capsys, "plan", "list")["plans"]
    assert listed["worker"] == {"model": "gpt-6-luna", "effort": "high"}
    kept = edit(capsys, "--name", "N")
    assert kept["coordinator"] == {"model": "claude-opus-5-5", "effort": None}
    assert kept["worker"] == {"model": "gpt-6-luna", "effort": "high"}
    # A new model drops the effort chosen for the old one.
    changed = edit(capsys, "--worker-model", "claude-sonnet-5-5", "--coordinator-model", "")
    assert (changed["coordinator"], changed["worker"]) == (
        None,
        {"model": "claude-sonnet-5-5", "effort": None},
    )
    before = snapshot()
    assert edit(capsys, "--worker-model", "opus", code=1)["code"] == "unknown_worker_model"
    assert snapshot() == before


# ----------------------------------------------------------------------- D2: sealed plan


def test_edit_of_a_sealed_plan_is_refused_and_changes_nothing(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. D2, criterion 7: a compiled plan refuses every edit with `plan_sealed`."""
    compile_plan(capsys, "p", {"a": "one", "b": "one"})
    before, state = snapshot(), plan_json_state()
    for options in (("--name", "X"), ("--hitl",), ("--name", "X", "--worker-model", "gpt-6-luna")):
        error = edit(capsys, *options, code=1)
        assert error["code"] == "plan_sealed"
        assert "'p'" in error["message"]
    assert snapshot() == before
    assert plan_json_state() == state
    # Who runs the work is not part of the sealed contract.
    assert edit(capsys, "--worker-model", "gpt-6-luna")["worker"]["model"] == "gpt-6-luna"


# ------------------------------------------------------------- D3: started tasks block hitl


def start_by_claim(capsys: pytest.CaptureFixture[str]) -> None:
    make_plan(capsys, "p", {"a": "one", "b": "one"}, hitl=True)
    claim_step(capsys, "a", "one")


def start_by_evidence(capsys: pytest.CaptureFixture[str]) -> None:
    make_plan(capsys, "p", {"a": "one", "b": "one"}, hitl=True)
    finish_task(capsys, "a")


def start_by_person_decision(capsys: pytest.CaptureFixture[str]) -> None:
    make_plan(capsys, "p", {"a": "choose", "b": "one"}, hitl=True)
    call(capsys, "decision", "resolve", "a", "pick", "left", "--yes")


@pytest.mark.parametrize(
    "start", [start_by_claim, start_by_evidence, start_by_person_decision],
    ids=["claimed", "evidence-delivered", "decision-settled-by-person"],
)  # fmt: skip
def test_hitl_edit_of_a_started_task_is_refused_and_changes_nothing(
    capsys: pytest.CaptureFixture[str], project: Path, backend: str, start: Any
) -> None:
    """kind: new. D3, criterion 8: `task_started`, message names task `a`, files byte-equal."""
    start(capsys)
    before, state = snapshot(), plan_json_state()
    assert hitl_of_members(backend) == {"a": True, "b": True}

    error = edit(capsys, "--no-hitl", code=1)

    assert error["code"] == "task_started"
    assert "task 'a'" in error["message"].lower()
    assert snapshot() == before
    assert plan_json_state() == state
    assert hitl_of_members(backend) == {"a": True, "b": True}


def test_name_edit_is_allowed_on_a_plan_with_a_started_task(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. D3: only a hitl change is blocked by a started task; `--name` still saves."""
    start_by_claim(capsys)
    assert edit(capsys, "--name", "X")["outcome"] == "saved"


# ------------------------------------------------------------- D4: open decisions block --no-hitl


def test_no_hitl_with_an_open_person_decision_is_refused(
    capsys: pytest.CaptureFixture[str], project: Path, backend: str
) -> None:
    """kind: new. D4, criterion 9: a decision with no rule and no agent: `workflow_gate`, nothing saved."""
    make_plan(capsys, "p", {"a": "choose"}, hitl=True)
    before, state = snapshot(), plan_json_state()

    error = edit(capsys, "--no-hitl", code=1)

    assert error["code"] == "workflow_gate"
    assert "a:pick" in error_text(error)
    assert snapshot() == before
    assert plan_json_state() == state
    assert hitl_of_members(backend) == {"a": True}


@pytest.mark.parametrize("workflow", ["flagged", "agent-choice"], ids=["rule", "agent"])
def test_no_hitl_with_a_rule_or_agent_decision_is_saved(
    capsys: pytest.CaptureFixture[str], project: Path, backend: str, workflow: str
) -> None:
    """kind: new. D4: a decision settled by rule or by agent does not block `--no-hitl`."""
    (STORE / "workflows" / "agent-choice@1.yaml").write_text(AGENT_CHOICE)
    make_plan(capsys, "p", {"a": workflow}, hitl=True)

    assert edit(capsys, "--no-hitl")["outcome"] == "saved"

    plan, tasks = load_plan(backend, "p")
    assert plan.hitl is False
    assert tasks["a"].hitl is False


# -------------------------------------------------------------------------------- guards


def test_create_show_repeat_delete_of_a_plain_plan_keep_working(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: guard. D7: create, show, repeated create (unchanged) and delete of a plain plan."""
    assert call(capsys, "plan", "create", "p", "--hitl", "--yes")["outcome"] == "saved"
    shown = call(capsys, "plan", "show", "p")
    assert (shown["id"], shown["hitl"]) == ("p", True)
    assert call(capsys, "plan", "create", "p", "--hitl", "--yes")["outcome"] == "unchanged"
    call(capsys, "plan", "delete", "p", "--yes")
    assert call(capsys, "plan", "show", "p", code=1)["code"] == "unknown_plan"


def test_create_with_other_hitl_is_plan_exists_and_keeps_the_plan(
    capsys: pytest.CaptureFixture[str], project: Path, backend: str
) -> None:
    """kind: guard. D8: `plan create` of an existing plan with another hitl is `plan_exists`."""
    call(capsys, "plan", "create", "p", "--hitl", "--yes")
    before = snapshot()
    error = call(capsys, "plan", "create", "p", "--no-hitl", "--yes", code=1)
    assert error["code"] == "plan_exists"
    assert snapshot() == before
    assert load_plan(backend, "p")[0].hitl is True


def test_task_create_in_a_sealed_plan_is_plan_sealed(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: guard. D9: a compiled plan takes no new task; no task file appears."""
    compile_plan(capsys, "p", {"a": "one"})
    write_request("r.md", "Extra.")
    before = snapshot()
    error = call(
        capsys, "task", "create", "extra", "r.md", "--plan", "p", "--workflow", "one@1", "--yes",
        code=1,
    )  # fmt: skip
    assert error["code"] == "plan_sealed"
    assert snapshot() == before


# --------------------------------------------------------------------- criterion 11: docs


@pytest.mark.parametrize("needle", ["plan edit", "--name", "--description"])
def test_plans_guide_documents_plan_edit(needle: str) -> None:
    """kind: new. Criterion 11: the served `references/plans.md` guide mentions the edit command."""
    text = (GUIDES / "plans.md").read_text()
    assert needle in text
