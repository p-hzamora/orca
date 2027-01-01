"""Store resolution order and the per-flavour Orca default store (pure, any OS)."""

from typing import Any

import pytest

LAYERS = ["option", "env", "settings-file", "project-config", "orca-default", "standalone-default"]
DIRS = {
    "option": "/s/opt",
    "env": "/s/env",
    "settings-file": "/s/envfile",
    "project-config": "/s/cfg",
    "orca-default": "/s/home",
    "standalone-default": ".orca-planner",
}


def resolve(flavour: str = "posix", **given: Any) -> Any:
    from orca_planner.interfaces.cli.store_location import StoreLayers, resolve_store_location

    layers: dict[str, Any] = {
        "backend_option": None,
        "store_option": None,
        "env": {},
        "settings": {},
        "project_storage": {},
    } | given
    return resolve_store_location(StoreLayers(**layers), flavour)


def configure(names: list[str]) -> dict[str, Any]:
    """File-backend layers with only the named layers set."""
    layers: dict[str, Any] = {"backend_option": "file", "env": {}, "settings": {}}
    for name in names:
        if name == "option":
            layers["store_option"] = DIRS[name]
        elif name == "env":
            layers["env"]["ORCA_PLANNER_STORE"] = DIRS[name]
        elif name == "settings-file":
            layers["settings"]["ORCA_PLANNER_STORE"] = DIRS[name]
        elif name == "project-config":
            layers["project_storage"] = {"backend": "file", "path": DIRS[name]}
        elif name == "orca-default":
            layers["env"] |= {"ORCA_PLANNER_CENTRAL": "1", "ORCA_PLANNER_HOME": DIRS[name]}
    return layers


@pytest.mark.parametrize(
    "rank", range(5), ids=[f"{a}>{b}" for a, b in zip(LAYERS, LAYERS[1:], strict=False)]
)
def test_store_location_pairwise_higher_layer_wins(rank: int) -> None:
    """Kind: new. Design 1.1 (and 4.4 order; Acceptance 3)."""
    high, low = LAYERS[rank], LAYERS[rank + 1]
    both = resolve(**configure([high, low]))
    assert (str(both.path), both.origin) == (DIRS[high], high)
    only_low = resolve(**configure([low]))
    assert (str(only_low.path), only_low.origin) == (DIRS[low], low)


def test_store_location_first_hit_across_all_layers() -> None:
    """Kind: new. Design 1.2."""
    names = LAYERS[:-1]
    for rank, winner in enumerate(names):
        found = resolve(**configure(names[rank:]))
        assert (str(found.path), found.origin) == (DIRS[winner], winner)
    last = resolve(**configure([]))
    assert (str(last.path), last.origin) == (".orca-planner", "standalone-default")


@pytest.mark.parametrize(
    ("store_env", "expected"),
    [(None, "/s/home/plans.sqlite3"), ("/s/env.db", "/s/env.db")],
    ids=["orca-default-fills-sqlite-path", "env-store-wins"],
)
def test_store_location_backend_resolves_independently_of_path(
    store_env: str | None, expected: str
) -> None:
    """Kind: new. Design 1.3: a `[storage] path` written for the file backend is ignored."""
    env = {
        "ORCA_PLANNER_BACKEND": "sqlite",
        "ORCA_PLANNER_CENTRAL": "1",
        "ORCA_PLANNER_HOME": "/s/home",
    }
    if store_env:
        env["ORCA_PLANNER_STORE"] = store_env
    found = resolve(env=env, project_storage={"backend": "file", "path": "/s/cfg"})
    assert found.backend == "sqlite"
    assert str(found.path) == expected


@pytest.mark.parametrize("backend", ["file", "sqlite"])
def test_store_location_central_without_home_falls_back_to_standalone(backend: str) -> None:
    """Kind: new. Design 1.5, and the empty-home row of 4.3."""
    found = resolve(
        backend_option=backend, env={"ORCA_PLANNER_CENTRAL": "1", "ORCA_PLANNER_HOME": ""}
    )
    expected = {"file": ".orca-planner", "sqlite": ".orca-planner/plans.sqlite3"}[backend]
    assert (str(found.path), found.origin) == (expected, "standalone-default")


ORCA_DEFAULTS = [
    ("posix", "/home/a/.config/orca/planner", "file", "/home/a/.config/orca/planner"),
    (
        "posix",
        "/home/a/.config/orca/planner",
        "sqlite",
        "/home/a/.config/orca/planner/plans.sqlite3",
    ),
    (
        "posix",
        "/Users/a/Library/Application Support/orca/planner",
        "sqlite",
        "/Users/a/Library/Application Support/orca/planner/plans.sqlite3",
    ),
    (
        "windows",
        r"C:\Users\a\AppData\Roaming\orca\planner",
        "file",
        r"C:\Users\a\AppData\Roaming\orca\planner",
    ),
    (
        "windows",
        r"C:\Users\a\AppData\Roaming\orca\planner",
        "sqlite",
        r"C:\Users\a\AppData\Roaming\orca\planner\plans.sqlite3",
    ),
    (
        "windows",
        r"\\?\C:\Users\a\AppData\Roaming\orca\planner",
        "sqlite",
        r"\\?\C:\Users\a\AppData\Roaming\orca\planner\plans.sqlite3",
    ),
    (
        "windows",
        "C:/Users/a/AppData/Roaming/orca/planner",
        "sqlite",
        r"C:\Users\a\AppData\Roaming\orca\planner\plans.sqlite3",  # Windows paths normalise "/"
    ),
]


@pytest.mark.parametrize(
    ("flavour", "home", "backend", "expected"),
    ORCA_DEFAULTS,
    ids=[
        "linux-file",
        "linux-sqlite",
        "macos-space",
        "win-file",
        "win-sqlite",
        "win-ext",
        "win-mixed",
    ],
)
def test_store_location_orca_default_keeps_the_home_spelling_per_flavour(
    flavour: str, home: str, backend: str, expected: str
) -> None:
    """Kind: new. Design 4.3."""
    found = resolve(
        flavour,
        backend_option=backend,
        env={"ORCA_PLANNER_CENTRAL": "1", "ORCA_PLANNER_HOME": home},
    )
    assert (str(found.path), found.origin) == (expected, "orca-default")


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        (
            {"store_option": r"C:\Users\a\opt", "env": {"ORCA_PLANNER_STORE": r"D:\env"}},
            r"C:\Users\a\opt",
        ),
        (
            {
                "env": {
                    "ORCA_PLANNER_STORE": r"D:\env",
                    "ORCA_PLANNER_CENTRAL": "1",
                    "ORCA_PLANNER_HOME": r"C:\Users\a\planner",
                }
            },
            r"D:\env",
        ),
    ],
    ids=["option>env", "env>orca-default"],
)
def test_store_location_resolution_order_holds_for_windows_paths(
    given: dict[str, Any], expected: str
) -> None:
    """Kind: new. Design 4.4."""
    found = resolve("windows", backend_option="file", **given)
    assert str(found.path) == expected
