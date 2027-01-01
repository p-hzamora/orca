"""`task edit --takes` and `--no-takes`: change the incoming links of a task in an open plan.

Driven through the CLI with `--json` on both storage backends (autouse `backend` fixture).
"""

import asyncio
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from plan_cli_support import (
    STORE,
    call,
    claim_step,
    compile_plan,
    load_plan,
    make_plan,
    snapshot,
    store_path,
)
from plan_cli_support import project as project  # noqa: F401  (fixture)

from orca_planner.bounded_context.planning.domain.entities.link import LinkMode
from orca_planner.interfaces.cli.bootstrap import make_storage

STEP = "id: {id}\nversion: 1\nkind: task\ndescription: {id}.\n{inputs}outputs: [{outputs}]\n"
STEP_END = "prompt: Do it.\ndone_when: [done]\n"
WORKFLOW = (
    "id: {id}\nversion: 1\nstatus: draft\ndescription: {id}.\ndiagram: |\n  flowchart TD\n"
    "    n[n]\nnodes:\n  n: {{uses: {id}-step@1}}\n"
)
# workflow -> (inputs, outputs); `one`, `takes-done` and `two-out` come from the shared fixture
EXTRA_FLOWS = {
    "hop": (["taken"], ["done_out"]),
    "mk-taken": ([], ["taken"]),
    "extra-only": ([], ["extra_out"]),
    "takes-both": (["done_out", "extra_out"], ["both"]),
    "w-out": ([], ["w_out"]),
    "w-in": (["w_out"], ["w_done"]),
}
WRITERS = ("w-out", "w-in")


@pytest.fixture(autouse=True)
def extra_workflows(project: Path) -> None:
    for name, (inputs, outputs) in EXTRA_FLOWS.items():
        head = STEP.format(
            id=f"{name}-step",
            inputs=f"inputs: [{', '.join(inputs)}]\n" if inputs else "",
            outputs=", ".join(outputs),
        )
        writes = 'writes: ["shared/**"]\n' if name in WRITERS else ""
        (STORE / "steps" / f"{name}-step@1.yaml").write_text(head + writes + STEP_END)
        (STORE / "workflows" / f"{name}@1.yaml").write_text(WORKFLOW.format(id=name))


def edit(capsys: pytest.CaptureFixture[str], task: str, *flags: str, code: int = 0) -> Any:
    return call(capsys, "task", "edit", task, *flags, "--yes", code=code)


def links_of(capsys: pytest.CaptureFixture[str]) -> set[tuple[str, str, str]]:
    shown = call(capsys, "plan", "show", "p")
    return {(x["from_task"], x["to_task"], ",".join(x["outputs"])) for x in shown["links"]}


def chain(capsys: pytest.CaptureFixture[str]) -> None:
    """a(one) -> b(takes-done) -> c(hop), then `late` (mk-taken, gives `taken`) created last."""
    make_plan(
        capsys,
        "p",
        {"a": "one", "b": "takes-done", "c": "hop", "late": "mk-taken"},
        takes={"b": "a:done_out", "c": "b:taken"},
    )
    assert call(capsys, "plan", "show", "p")["order"] == ["a", "b", "c", "late"]


def test_a_task_takes_from_a_task_added_later(
    capsys: pytest.CaptureFixture[str], backend: str
) -> None:
    chain(capsys)
    assert edit(capsys, "c", "--takes", "late:taken")["outcome"] == "edited"
    assert links_of(capsys) == {("a", "b", "done_out"), ("late", "c", "taken")}
    assert call(capsys, "plan", "show", "p")["order"] == ["a", "b", "late", "c"]
    assert load_plan(backend, "p")[0].tasks == ("a", "b", "late", "c")
    assert "late -->|taken| c" in call(capsys, "plan", "show", "p")["mermaid"]


def test_the_first_task_can_take_from_the_last(
    capsys: pytest.CaptureFixture[str], backend: str
) -> None:
    """Only `late` moves ahead of `a`; the others keep their order."""
    chain(capsys)
    edit(capsys, "a", "--workflow", "hop", "--takes", "late:taken")
    assert load_plan(backend, "p")[0].tasks == ("late", "a", "b", "c")
    assert call(capsys, "plan", "show", "p")["order"] == ["late", "a", "b", "c"]


def test_a_cycle_is_refused_and_changes_nothing(capsys: pytest.CaptureFixture[str]) -> None:
    chain(capsys)
    before = snapshot()
    error = edit(capsys, "a", "--workflow", "hop", "--takes", "b:taken", code=1)
    assert error["code"] == "invalid_plan"
    assert "cycle" in str(error["metadata"]["errors"])
    assert snapshot() == before


def test_no_takes_removes_every_link(capsys: pytest.CaptureFixture[str]) -> None:
    chain(capsys)
    assert edit(capsys, "c", "--workflow", "one", "--no-takes")["outcome"] == "edited"
    assert links_of(capsys) == {("a", "b", "done_out")}


def test_no_takes_on_a_task_that_needs_an_input_is_refused(
    capsys: pytest.CaptureFixture[str],
) -> None:
    chain(capsys)
    before = snapshot()
    assert edit(capsys, "c", "--no-takes", code=1)["code"] == "invalid_plan"
    assert snapshot() == before


def test_workflow_and_first_link_change_together(capsys: pytest.CaptureFixture[str]) -> None:
    """`late` has no inputs; it moves to a workflow that needs one and gets its link at once."""
    chain(capsys)
    before = snapshot()
    assert edit(capsys, "late", "--workflow", "hop", code=1)["code"] == "invalid_plan"
    assert snapshot() == before
    result = edit(capsys, "late", "--workflow", "hop", "--takes", "b:taken")
    assert (result["outcome"], result["workflow"]) == ("edited", "hop@1")
    assert ("b", "late", "taken") in links_of(capsys)


def test_request_and_links_apply_together(capsys: pytest.CaptureFixture[str]) -> None:
    chain(capsys)
    Path("r2.md").write_text("New late.")
    edit(capsys, "late", "--workflow", "hop", "--request", "r2.md", "--takes", "b:taken")
    shown = call(capsys, "task", "show", "late")
    assert (shown["request"], shown["workflow"]) == ("New late.", "hop@1")


def test_kept_links_keep_their_mode_and_metadata(
    capsys: pytest.CaptureFixture[str], backend: str
) -> None:
    chain(capsys)

    async def retag() -> None:
        async with make_storage(backend, store_path(backend)).write() as repository:
            plan = await repository.find_plan("p")
            assert plan is not None
            links = tuple(
                replace(x, mode=LinkMode.AFTER_TASK, metadata={"why": "kept"})
                if x.to_task == "c"
                else x
                for x in plan.links
            )
            await repository.save_plan(replace(plan, links=links))

    asyncio.run(retag())
    Path("r2.md").write_text("New c.")
    edit(capsys, "c", "--request", "r2.md", "--takes", "b:taken")
    (kept,) = load_plan(backend, "p")[0].links_into("c")
    assert (kept.mode, dict(kept.metadata)) == (LinkMode.AFTER_TASK, {"why": "kept"})
    edit(capsys, "late", "--workflow", "hop", "--takes", "b:taken")
    (fresh,) = load_plan(backend, "p")[0].links_into("late")
    assert (fresh.mode, dict(fresh.metadata)) == (LinkMode.AFTER_OUTPUT, {})


def test_outgoing_links_are_untouched_and_must_stay_valid(
    capsys: pytest.CaptureFixture[str],
) -> None:
    chain(capsys)
    before = snapshot()
    error = edit(capsys, "b", "--workflow", "one", "--no-takes", code=1)
    assert error["code"] == "invalid_plan"
    assert "taken" in str(error["metadata"]["errors"])
    assert snapshot() == before
    Path("r2.md").write_text("New b.")
    edit(capsys, "b", "--request", "r2.md", "--takes", "a:done_out")
    assert ("b", "c", "taken") in links_of(capsys)


@pytest.mark.parametrize(
    ("flags", "text"),
    [
        (["--takes", "ghost:taken"], "unknown task"),
        (["--takes", "c:taken"], "itself"),
        (["--takes", "late:nothing"], "declares no output"),
        (["--takes", "late:taken", "--takes", "a:done_out"], "no step takes"),
    ],
)
def test_the_checks_of_create_apply(
    capsys: pytest.CaptureFixture[str], flags: list[str], text: str
) -> None:
    chain(capsys)
    before = snapshot()
    error = edit(capsys, "c", *flags, code=1)
    assert error["code"] == "invalid_plan"
    assert text in str(error["metadata"]["errors"])
    assert snapshot() == before


def test_a_task_of_another_plan_is_unknown(capsys: pytest.CaptureFixture[str]) -> None:
    chain(capsys)
    make_plan(capsys, "q", {"z": "mk-taken"})
    before = snapshot()
    assert edit(capsys, "c", "--takes", "z:taken", code=1)["code"] == "invalid_plan"
    assert snapshot() == before


def test_both_flags_are_a_usage_error(capsys: pytest.CaptureFixture[str]) -> None:
    chain(capsys)
    before = snapshot()
    assert edit(capsys, "c", "--takes", "b:taken", "--no-takes", code=2)["code"] == (
        "invalid_usage"
    )
    assert snapshot() == before


def test_repeating_an_edit_is_unchanged_whatever_the_flag_order(
    capsys: pytest.CaptureFixture[str],
) -> None:
    make_plan(capsys, "p", {"a": "one", "e": "extra-only"})
    Path("both.md").write_text("Both.")
    call(capsys, "task", "create", "both", "both.md", "--plan", "p", "--workflow", "takes-both@1",
         "--takes", "a:done_out", "--takes", "e:extra_out", "--yes")  # fmt: skip
    before = snapshot()
    for flags in (
        ["--takes", "a:done_out", "--takes", "e:extra_out"],
        ["--takes", "e:extra_out", "--takes", "a:done_out"],
    ):
        assert edit(capsys, "both", *flags)["outcome"] == "unchanged"
    assert snapshot() == before


def test_the_started_and_sealed_limits_stay(capsys: pytest.CaptureFixture[str]) -> None:
    chain(capsys)
    claim_step(capsys, "late", "n")
    before = snapshot()
    assert edit(capsys, "late", "--workflow", "hop", "--takes", "b:taken", code=1)["code"] == (
        "task_started"
    )
    assert snapshot() == before
    links = [{"from": "s1", "to": "s2", "outputs": ["done_out"]}]
    compile_plan(capsys, "s", {"s1": "one", "s2": "takes-done"}, links)
    assert edit(capsys, "s2", "--takes", "s1:done_out", code=1)["code"] == "plan_sealed"


def test_a_stopped_plan_is_edited_and_stays_stopped(capsys: pytest.CaptureFixture[str]) -> None:
    chain(capsys)
    call(capsys, "plan", "stop", "p", "--yes")
    assert edit(capsys, "c", "--takes", "late:taken")["outcome"] == "edited"
    assert call(capsys, "plan", "show", "p")["stopped"] is True


def test_instructions_follow_the_edited_links(capsys: pytest.CaptureFixture[str]) -> None:
    """`a` now waits for `late`, so only `late` is ready."""
    chain(capsys)
    assert call(capsys, "plan", "show", "p")["ready"] == ["a:one", "late:n"]
    edit(capsys, "a", "--workflow", "hop", "--takes", "late:taken")
    assert call(capsys, "plan", "show", "p")["ready"] == ["late:n"]
    shown = call(capsys, "instructions", "p")
    assert [(x["task"], x["node"]) for x in shown["actions"]] == [("late", "n")]


def test_overlapping_writes_follow_the_new_order(capsys: pytest.CaptureFixture[str]) -> None:
    """`p2` waits for `p1` (same paths, created first). After `p1` takes from `p2`, `p2` runs
    first and `p1` is the one that waits."""
    make_plan(capsys, "p", {"p1": "w-out", "p2": "w-out"})
    before = call(capsys, "plan", "show", "p")
    assert (before["ready"], before["blocked"]) == (["p1:n"], {"p2:n": ["p1:n"]})
    edit(capsys, "p1", "--workflow", "w-in", "--takes", "p2:w_out")
    after = call(capsys, "plan", "show", "p")
    assert after["order"] == ["p2", "p1"]
    assert (after["ready"], after["blocked"]) == (["p2:n"], {"p1:n": ["p2:n"]})
