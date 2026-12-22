"""Locks on the files of a worktree that several steps of one task share."""

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Final

from orca_planner.exceptions.planning_errors import InvalidLockPath
from orca_planner.shared.paths import overlaps

# Git has one index per worktree, so staging and committing needs a lock of its own.
COMMIT_LOCK: Final = "@commit"


@dataclass(frozen=True, slots=True, kw_only=True)
class LockHolder:
    path: str
    step: str
    assignment: str


def lock_path(raw: str) -> str:
    """A lock name in its stored form: repository-relative, `/` separators, `.` for everything.

    Raises:
        InvalidLockPath: If it is blank, absolute, leaves the repository or is an unknown `@` name.
    """
    text = raw.strip().replace("\\", "/")
    if text == COMMIT_LOCK:
        return text
    parts = [p for p in text.split("/") if p not in {"", "."}]
    drive = text[1:2] == ":"
    if not text or text.startswith(("/", "@", "~")) or drive or ".." in parts:
        raise InvalidLockPath(raw)
    return "/".join(parts) or "."


def clash(left: str, right: str) -> bool:
    """Whether two locks cannot be held at once. Case is ignored: some file systems do."""
    if COMMIT_LOCK in (left, right):
        return left == right
    return overlaps(left.casefold(), right.casefold())


def clashing(wanted: Iterable[str], held: Iterable[LockHolder]) -> tuple[LockHolder, ...]:
    paths = tuple(wanted)
    return tuple(h for h in held if any(clash(p, h.path) for p in paths))
