import json
import re
from pathlib import Path

import pytest

from orca_planner.interfaces.cli.app import run
from orca_planner.interfaces.cli.bootstrap import CliState


@pytest.fixture(autouse=True)
def isolate(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.chdir(tmp_path)
    monkeypatch.delenv("ORCA_PLANNER_STORE", raising=False)
    monkeypatch.delenv("ORCA_PLANNER_ENV_FILE", raising=False)
    monkeypatch.setenv("XDG_STATE_HOME", str(tmp_path / "state"))


def test_retries_and_confirmation(capsys: pytest.CaptureFixture[str]) -> None:
    Path("request").write_text("Import CSV")
    args = ["plan", "create", "csv", "request", "--no-hitl", "--json"]
    assert run(args) == 2
    error = json.loads(capsys.readouterr().out)["error"]
    assert error["code"] == "confirmation_required"
    assert error["next_steps"]
    assert not Path(".orca-planner").exists()
    for outcome in ("saved", "unchanged"):
        assert run([*args, "--yes"]) == 0
        assert json.loads(capsys.readouterr().out)["result"]["outcome"] == outcome
    assert run(["task", "show", "csv"]) == 0
    assert capsys.readouterr().out.startswith("Task csv")


@pytest.mark.parametrize("args", [["--help"], ["--version"], ["task", "show", "--help"]])
def test_eager_options_skip_configuration(args: list[str]) -> None:
    assert run(["--env-file", "missing.env", *args]) == 0
    assert not Path(".orca-planner").exists()


def test_usage_and_text_error_streams(capsys: pytest.CaptureFixture[str]) -> None:
    assert run(["--env-file", "missing", "task", "show", "--json"]) == 2
    output = capsys.readouterr()
    assert json.loads(output.out)["error"]["code"] == "invalid_usage"
    assert output.err == ""
    assert run(["task", "show", "absent"]) == 1
    output = capsys.readouterr()
    assert output.out == ""
    assert "next:" in output.err


def test_settings_file_selects_the_store(capsys: pytest.CaptureFixture[str]) -> None:
    Path("test.env").write_text("ORCA_PLANNER_STORE=chosen.db\n")
    Path("request").write_text("Import CSV")
    args = ["--env-file", "test.env", "plan", "create", "csv", "request", "--hitl", "--yes"]
    args.append("--json")
    assert run(args) == 0
    capsys.readouterr()
    assert Path("chosen.db").exists()
    assert not Path(".orca-planner").exists()
    assert run(["--store", "chosen.db", "task", "show", "csv", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["result"]["next_step"] == "decomposition"


def test_plan_delete_is_listed_with_its_options(capsys: pytest.CaptureFixture[str]) -> None:
    """Kind: new. The command and its options are part of the CLI surface."""
    assert run(["task", "--help"]) == 0
    assert "delete" in capsys.readouterr().out
    assert run(["task", "delete", "--help"]) == 0
    help_text = capsys.readouterr().out
    for option in ("--force", "--yes", "-y", "--json"):
        assert option in help_text


def test_interrupted(monkeypatch: pytest.MonkeyPatch) -> None:
    def interrupted(self: CliState) -> None:
        raise KeyboardInterrupt

    monkeypatch.setattr(CliState, "build", interrupted)
    assert run(["task", "show", "csv"]) == 130


def test_guide_lookup(capsys: pytest.CaptureFixture[str]) -> None:
    assert run(["skills", "get", "orca-planner", "--json"]) == 0
    assert "--workflow" in json.loads(capsys.readouterr().out)["result"]["content"]
    assert run(["skills", "get", "missing", "--json"]) == 2
    assert json.loads(capsys.readouterr().out)["error"]["metadata"] == {
        "available": ["orca-planner"]
    }


def test_guide_references(capsys: pytest.CaptureFixture[str]) -> None:
    assert run(["skills", "list", "--json"]) == 0
    (guide,) = json.loads(capsys.readouterr().out)["result"]["guides"]
    names = [ref["name"] for ref in guide["references"]]
    assert {"plans", "tasks", "instructions", "store"} <= set(names)

    # Every reference the guide's table names exists, and each one is served.
    assert run(["skills", "get", "orca-planner", "--json"]) == 0
    content = json.loads(capsys.readouterr().out)["result"]["content"]
    for name in names:
        assert re.search(rf"\| `{name}`\s*\|", content)
        assert run(["skills", "get", "orca-planner", "--reference", name, "--json"]) == 0
        result = json.loads(capsys.readouterr().out)["result"]
        assert result["reference"] == name and result["content"].startswith("# ")

    assert run(["skills", "get", "orca-planner", "--reference", "nope", "--json"]) == 2
    assert "tasks" in json.loads(capsys.readouterr().out)["error"]["metadata"]["available"]


@pytest.mark.parametrize("args", [["task", "seal", "csv"], ["step", "put", "csv", "task.json"]])
def test_unconfirmed_writes_skip_bootstrap(
    args: list[str], capsys: pytest.CaptureFixture[str]
) -> None:
    assert run(["--env-file", "missing.env", *args, "--json"]) == 2
    assert json.loads(capsys.readouterr().out)["error"]["code"] == "confirmation_required"
    assert not Path(".orca-planner").exists()


def test_unexpected_error_is_logged(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    def fail(self: CliState) -> None:
        raise RuntimeError("internal detail")

    monkeypatch.setattr(CliState, "build", fail)
    assert run(["task", "show", "csv", "--json"]) == 1
    output = capsys.readouterr()
    assert json.loads(output.out)["error"]["code"] == "CMN-500"
    assert "internal detail" not in output.out
    assert "internal detail" in Path("state/orca-planner/errors.log").read_text()
