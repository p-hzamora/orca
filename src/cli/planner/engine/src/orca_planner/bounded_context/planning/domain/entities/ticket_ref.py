"""The tracker ticket a task comes from: enough to show it, open it and read it again."""

from dataclasses import dataclass
from typing import Final, Literal, Self, get_args
from urllib.parse import urlsplit

from orca_planner.exceptions.planning_errors import InvalidTicket

TicketProvider = Literal["jira", "linear", "github", "gitlab"]
PROVIDERS: Final[tuple[TicketProvider, ...]] = get_args(TicketProvider)
_REQUIRED: Final[tuple[str, ...]] = ("provider", "key", "url")
_OPTIONAL: Final[tuple[str, ...]] = ("title", "account")
_MAX_LENGTH: Final[int] = 2048


def _is_web_address(url: str) -> bool:
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    return parts.scheme in ("http", "https") and bool(parts.hostname)


@dataclass(frozen=True, slots=True, kw_only=True)
class TicketRef:
    """A ticket of an issue tracker. The planner stores the reference and never calls the tracker."""

    provider: TicketProvider
    key: str  # as people write it: PROJ-42 or #17
    url: str
    title: str = ""
    # The tracker login or workspace that reads the ticket; a key alone can exist in several.
    account: str = ""

    @classmethod
    def from_fields(cls, fields: dict[str, str]) -> Self:
        """Build a reference from untrusted text fields.

        Raises:
            InvalidTicket: If a field is unknown, missing, too long, holds a control character,
                or the URL is not a web address.
        """
        if unknown := sorted(set(fields) - {*_REQUIRED, *_OPTIONAL}):
            raise InvalidTicket(f"unknown field {unknown[0]!r}")
        cleaned = {name: value.strip() for name, value in fields.items()}
        if missing := [name for name in _REQUIRED if not cleaned.get(name)]:
            raise InvalidTicket(f"{missing[0]} is missing")
        for name, value in cleaned.items():
            if len(value) > _MAX_LENGTH:
                raise InvalidTicket(f"{name} is longer than {_MAX_LENGTH} characters")
            if any(ord(char) < 32 or ord(char) == 127 for char in value):
                raise InvalidTicket(f"{name} holds a line break or control character")
        provider = next((known for known in PROVIDERS if known == cleaned["provider"]), None)
        if provider is None:
            raise InvalidTicket(f"provider must be one of {', '.join(PROVIDERS)}")
        if not _is_web_address(cleaned["url"]):
            raise InvalidTicket("url must be an http or https address")
        return cls(
            provider=provider,
            key=cleaned["key"],
            url=cleaned["url"],
            title=cleaned.get("title", ""),
            account=cleaned.get("account", ""),
        )
