"""The project a task belongs to: an absolute directory with a platform-aware identity."""

import ntpath
import posixpath
import unicodedata
from dataclasses import dataclass, field
from typing import Literal, Self

from orca_planner.exceptions.planning_errors import InvalidProject

PathFlavour = Literal["posix", "macos", "windows"]


def _clean(text: str) -> str:
    if not text.strip():
        raise InvalidProject(text, "the project path is blank")
    if "\x00" in text:
        raise InvalidProject(text, "the project path contains a NUL character")
    return text.strip()


def _posix(text: str, flavour: PathFlavour) -> tuple[str, str]:
    if not text.startswith("/"):
        raise InvalidProject(text, "the project path must be absolute")
    display = posixpath.normpath(text)
    if display.startswith("//") and not display.startswith("///"):
        display = "/" + display.lstrip("/")
    key = unicodedata.normalize("NFC", display).casefold() if flavour == "macos" else display
    return key, display


def _windows(text: str) -> tuple[str, str]:
    path = text
    if path.startswith("\\\\?\\UNC\\"):
        path = "\\\\" + path[len("\\\\?\\UNC\\") :]
    elif path.startswith("\\\\?\\"):
        path = path[len("\\\\?\\") :]
    drive, rest = ntpath.splitdrive(path)
    if not drive or (not drive.startswith("\\\\") and not rest.startswith(("\\", "/"))):
        raise InvalidProject(text, "the project path must be absolute (drive or UNC)")
    display = ntpath.normpath(path)
    key = display.replace("\\", "/").casefold()
    return key, display


@dataclass(frozen=True, slots=True)
class ProjectRef:
    """A project directory. Only `key` takes part in equality; `display` keeps the user's spelling.

    Paths are handled lexically: dots and trailing separators are removed, symlinks are
    never resolved.
    """

    key: str
    display: str = field(compare=False)

    @classmethod
    def from_text(cls, text: str, flavour: PathFlavour) -> Self:
        """Build a reference from an absolute path written for the given platform.

        Raises:
            InvalidProject: If the text is blank, holds a NUL or is not absolute.
        """
        cleaned = _clean(text)
        key, display = _windows(cleaned) if flavour == "windows" else _posix(cleaned, flavour)
        return cls(key=key, display=display)

    def __str__(self) -> str:
        return self.display
