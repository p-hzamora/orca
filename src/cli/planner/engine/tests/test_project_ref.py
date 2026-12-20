"""`ProjectRef`: canonical project key and display per path flavour (pure, any OS)."""

import pytest

PLANNING = "orca_planner.bounded_context.planning"


@pytest.mark.parametrize(
    ("flavour", "text", "key", "display"),
    [
        ("posix", "/home/a/x/", "/home/a/x", "/home/a/x"),
        ("posix", "/home/a/./y/../x", "/home/a/x", "/home/a/x"),
        ("posix", "/Home/A/x", "/Home/A/x", "/Home/A/x"),
        ("macos", "/Users/Me/x", "/users/me/x", "/Users/Me/x"),
        ("windows", r"C:\Users\A\proj", "c:/users/a/proj", r"C:\Users\A\proj"),
        ("windows", "c:/users/a/proj/", "c:/users/a/proj", r"c:\users\a\proj"),
        ("windows", r"\\?\C:\Users\A\proj", "c:/users/a/proj", r"C:\Users\A\proj"),
        ("windows", r"C:\Users\A\..\A\proj", "c:/users/a/proj", r"C:\Users\A\proj"),
    ],
    ids=[
        "posix-trailing",
        "posix-dots",
        "posix-case-kept",
        "macos-fold",
        "win-backslash",
        "win-slash-trailing",
        "win-extended",
        "win-dotdot",
    ],
)
def test_project_ref_canonical_key_and_display(
    flavour: str, text: str, key: str, display: str
) -> None:
    """Kind: new. Design 4.1."""
    import importlib

    ref = importlib.import_module(f"{PLANNING}.domain.entities.project_ref").ProjectRef
    parsed = ref.from_text(text, flavour)
    assert (parsed.key, parsed.display, str(parsed)) == (key, display, display)


@pytest.mark.parametrize(
    ("flavour", "first", "second", "same"),
    [
        ("windows", r"C:\Users\A\proj", "c:/users/a/proj/", True),
        ("macos", "/Users/Me/x", "/users/me/x", True),
        ("posix", "/Home/A/x", "/home/a/x", False),
    ],
    ids=["windows-spellings", "macos-case", "posix-case"],
)
def test_project_ref_equality_follows_the_key_not_the_spelling(
    flavour: str, first: str, second: str, same: bool
) -> None:
    """Kind: new. Design 4.1 (equal keys compare and hash equal)."""
    import importlib

    ref = importlib.import_module(f"{PLANNING}.domain.entities.project_ref").ProjectRef
    one, other = ref.from_text(first, flavour), ref.from_text(second, flavour)
    assert (one == other) is same
    assert (hash(one) == hash(other)) is same


@pytest.mark.parametrize(
    ("flavour", "text"),
    [
        ("posix", "proj"),
        ("posix", ""),
        ("posix", "~/x"),
        ("windows", "C:proj"),
    ],
    ids=["relative", "blank", "tilde", "drive-relative"],
)
def test_project_ref_rejects_text_that_is_not_an_absolute_directory(
    flavour: str, text: str
) -> None:
    """Kind: new. Design 4.2."""
    import importlib

    ref = importlib.import_module(f"{PLANNING}.domain.entities.project_ref").ProjectRef
    errors = importlib.import_module("orca_planner.exceptions.planning_errors")
    with pytest.raises(errors.InvalidProject):
        ref.from_text(text, flavour)
