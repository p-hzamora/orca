"""Where the plan store lives: one pure resolution, from the highest layer that names it."""

import sys
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import PurePath, PurePosixPath, PureWindowsPath
from typing import Final, Literal

from orca_planner.bounded_context.planning.domain.entities.project_ref import PathFlavour
from orca_planner.interfaces.cli.errors import InvalidSettings

Origin = Literal[
    "option", "env", "settings-file", "project-config", "orca-default", "standalone-default"
]
Backend = Literal["file", "sqlite"]

BACKENDS: Final = ("file", "sqlite")
DEFAULT_STORES: Final = {"file": ".orca-planner", "sqlite": ".orca-planner/plans.sqlite3"}
CENTRAL_ENV: Final = "ORCA_PLANNER_CENTRAL"
HOME_ENV: Final = "ORCA_PLANNER_HOME"
SQLITE_NAME: Final = "plans.sqlite3"


@dataclass(frozen=True, slots=True)
class StoreLocation:
    backend: Backend
    path: PurePath
    origin: Origin


@dataclass(frozen=True, slots=True)
class StoreLayers:
    backend_option: str | None
    store_option: str | None
    env: Mapping[str, str]  # ORCA_PLANNER_BACKEND / STORE / HOME / CENTRAL
    settings: Mapping[str, str | None]  # the settings file
    project_storage: Mapping[str, object]  # [storage] backend, path


def host_flavour() -> PathFlavour:
    """The only reader of the platform: how paths of this machine are written."""
    if sys.platform == "win32":
        return "windows"
    return "macos" if sys.platform == "darwin" else "posix"


def _backend(layers: StoreLayers) -> str:
    if layers.backend_option:
        return layers.backend_option
    if value := layers.env.get("ORCA_PLANNER_BACKEND"):
        return value
    if value := layers.settings.get("ORCA_PLANNER_BACKEND"):
        return value
    if isinstance(configured := layers.project_storage.get("backend"), str) and configured:
        return configured
    return "file"


def resolve_store_location(
    layers: StoreLayers, flavour: Literal["posix", "windows"] = "posix"
) -> StoreLocation:
    """Backend and path resolve independently, each from the highest layer that names it.

    Order: option, environment, settings file, project config, the Orca-wide default
    (only when Orca started the process), the standalone default. A project `[storage] path`
    describes its own backend's store, so it applies only when that backend was chosen.

    Raises:
        InvalidSettings: On an unknown backend.
    """
    pure = PureWindowsPath if flavour == "windows" else PurePosixPath
    name = _backend(layers)
    if name not in BACKENDS:
        raise InvalidSettings(f"Unknown storage backend {name!r}; use one of {BACKENDS}.")
    backend: Backend = "sqlite" if name == "sqlite" else "file"
    if layers.store_option:
        return StoreLocation(backend, pure(layers.store_option), "option")
    if value := layers.env.get("ORCA_PLANNER_STORE"):
        return StoreLocation(backend, pure(value), "env")
    if value := layers.settings.get("ORCA_PLANNER_STORE"):
        return StoreLocation(backend, pure(value), "settings-file")
    configured = layers.project_storage.get("path")
    project_backend = layers.project_storage.get("backend", "file")
    if isinstance(configured, str) and configured and project_backend == backend:
        return StoreLocation(backend, pure(configured), "project-config")
    home = layers.env.get(HOME_ENV, "")
    if layers.env.get(CENTRAL_ENV) == "1" and home:
        path = pure(home) / SQLITE_NAME if backend == "sqlite" else pure(home)
        return StoreLocation(backend, path, "orca-default")
    return StoreLocation(backend, pure(DEFAULT_STORES[backend]), "standalone-default")


__all__ = [
    "BACKENDS",
    "DEFAULT_STORES",
    "StoreLayers",
    "StoreLocation",
    "host_flavour",
    "resolve_store_location",
]
