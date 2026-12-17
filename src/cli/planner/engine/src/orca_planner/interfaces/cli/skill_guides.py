"""Agent guides served by Orca: `<guide>.md` plus `<guide>/references/<name>.md` in `src/cli/skills/guides`.

The guides and the install stub live in Orca's skill system (`orca skills get orca-planner`,
`orca skills install`). The engine reads the same files from a checkout; a copy of the engine without
Orca's guides, such as the packaged one, points at the Orca command instead."""

from importlib.resources import files
from importlib.resources.abc import Traversable
from pathlib import Path

GUIDES_FOLDER = "skill_guides"
# Source checkout: <orca>/src/cli/planner/engine/src/orca_planner/interfaces/cli/skill_guides.py
ORCA_GUIDES = Path(__file__).resolve().parents[6] / "skills" / "guides"
SUFFIX = ".md"
REFERENCES = "references"
PLANNER_GUIDE = "orca-planner"  # Orca's guides folder also holds the other Orca skills


def _root() -> Traversable | Path:
    packaged = files("orca_planner").joinpath(GUIDES_FOLDER)  # hatch force-include in the wheel
    return packaged if packaged.is_dir() else ORCA_GUIDES


def _markdown(folder: Traversable | Path) -> dict[str, str]:
    if not folder.is_dir():
        return {}
    return {
        item.name.removesuffix(SUFFIX): item.read_text(encoding="utf-8")
        for item in folder.iterdir()
        if item.is_file() and item.name.endswith(SUFFIX)
    }


def guides() -> dict[str, str]:
    """Guide name to Markdown."""
    return {name: text for name, text in _markdown(_root()).items() if name == PLANNER_GUIDE}


def references(guide: str) -> dict[str, str]:
    """Reference name to Markdown for one guide."""
    return _markdown(_root().joinpath(guide, REFERENCES))


def title(content: str) -> str:
    """Text of the first Markdown heading, or "" when there is none."""
    return next((ln.lstrip("# ").strip() for ln in content.splitlines() if ln.startswith("#")), "")
