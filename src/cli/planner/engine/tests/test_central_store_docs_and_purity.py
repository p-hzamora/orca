"""Served guide and domain purity for the central plan store."""

import ast
from pathlib import Path

import pytest

import orca_planner

ENGINE_SRC = Path(orca_planner.__file__).parent
PLANNING = ENGINE_SRC / "bounded_context" / "planning"
GUIDE = Path(__file__).parents[3] / "skills" / "guides" / "orca-planner" / "references"

FORBIDDEN_IN_PURE_DOMAIN = {
    "os", "sys", "pathlib", "pydantic", "yaml", "typer", "click", "subprocess", "shutil",
    "tempfile", "asyncio", "sqlite3", "json",
}  # fmt: skip


def imported_modules(path: Path) -> set[str]:
    found: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            found |= {alias.name for alias in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module and not node.level:
            found.add(node.module)
    return found


@pytest.mark.parametrize(
    "relative",
    ["domain/entities/project_ref.py", "domain/services/store_import.py"],
    ids=["project_ref", "store_import"],
)
def test_new_domain_modules_import_no_io_or_framework(relative: str) -> None:
    """Kind: new (design 5.3, new part: the files must exist and stay pure)."""
    assert (PLANNING / relative).is_file(), f"{relative} does not exist"
    modules = {name.split(".")[0] for name in imported_modules(PLANNING / relative)}
    assert modules.isdisjoint(FORBIDDEN_IN_PURE_DOMAIN)


def test_planning_imports_no_workflow_internals() -> None:
    """Kind: guard (design 5.3, existing part): Planning reaches Workflow only through ports."""
    offenders = sorted(
        str(path.relative_to(PLANNING))
        for path in PLANNING.rglob("*.py")
        if any(
            m.startswith("orca_planner.bounded_context.workflow") for m in imported_modules(path)
        )
        and "infrastructure" not in path.parts
    )
    assert offenders == []


def test_store_guide_documents_the_central_store() -> None:
    """Kind: new. Design 5.4 (Acceptance 9): terms, and the resolution order in one line."""
    text = (GUIDE / "store.md").read_text()
    for term in (
        "plan store",
        "user workflow store",
        "ORCA_PLANNER_CENTRAL",
        "store import",
        "store_clash",
    ):
        assert term in text, term
    order = [
        line
        for line in text.splitlines()
        if "--store" in line and "ORCA_PLANNER_STORE" in line and "[storage] path" in line
    ]
    assert order, "no line states the order"
    line = order[0]
    assert line.index("--store") < line.index("ORCA_PLANNER_STORE") < line.index("[storage] path")


def test_orca_guide_says_defaults_follow_the_tasks_project() -> None:
    """Kind: new. Design 5.4: `orca.md` states which project's defaults dispatch uses."""
    text = (GUIDE / "orca.md").read_text().lower()
    assert "task's project" in text
