"""A `plan.json` written before plans had a name and description still loads (criterion 3, D1).

File backend only: the document is written by hand in the previous schema (`id`, `hitl`,
`tasks`, `links`, `open`), so the test is about the stored bytes, not about the CLI.
"""

import asyncio
import json
from pathlib import Path

import pytest
from plan_cli_support import STORE, call, make_plan, store_path
from plan_cli_support import project as project  # noqa: F401  (fixture)

from orca_planner.interfaces.cli.bootstrap import make_storage

OLD_PLAN_JSON = '{"id": "p1", "hitl": true, "tasks": [], "links": [], "open": true}'


@pytest.fixture(autouse=True)
def backend(monkeypatch: pytest.MonkeyPatch) -> str:
    """These tests are about the file layout: override the suite-wide backend matrix."""
    monkeypatch.setenv("ORCA_PLANNER_BACKEND", "file")
    return "file"


def write_old_plan(capsys: pytest.CaptureFixture[str]) -> None:
    make_plan(capsys, "p1", hitl=True)
    path = STORE / "plans" / "p1" / "plan.json"
    path.write_text(OLD_PLAN_JSON)
    assert set(json.loads(path.read_text())) == {"id", "hitl", "tasks", "links", "open"}


def test_old_plan_json_loads_with_empty_name_and_description(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. D1: the file adapter's plan read path gives `name == ""` and `description == ""`."""
    write_old_plan(capsys)

    async def read() -> object:
        async with make_storage("file", store_path("file")).write() as repository:
            return await repository.find_plan("p1")

    plan = asyncio.run(read())
    assert (plan.id, plan.hitl, plan.open) == ("p1", True, True)  # type: ignore[attr-defined]
    assert (plan.name, plan.description) == ("", "")  # type: ignore[attr-defined]
    assert plan.parallel_tasks is False  # type: ignore[attr-defined]
    assert (plan.coordinator, plan.worker) == (None, None)  # type: ignore[attr-defined]


def test_old_plan_json_appears_in_plan_summaries_with_empty_name_and_description(
    capsys: pytest.CaptureFixture[str], project: Path
) -> None:
    """kind: new. D1: `plan_summaries()` and `plan list` carry empty name and description."""
    write_old_plan(capsys)
    summaries = asyncio.run(make_storage("file", store_path("file")).plan_summaries())
    assert [(s.plan_id, s.name, s.description) for s in summaries] == [("p1", "", "")]
    listed = call(capsys, "plan", "list")["plans"]
    assert [(i["plan_id"], i["name"], i["description"]) for i in listed] == [("p1", "", "")]
