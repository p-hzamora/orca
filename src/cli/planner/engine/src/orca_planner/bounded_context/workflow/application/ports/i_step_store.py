from typing import Protocol

from orca_planner.bounded_context.workflow.domain.entities.step import Step


class IVersionedStore[T](Protocol):
    """Steps and workflows in layers, searched in `layers()` order (highest precedence first)."""

    def layers(self) -> tuple[str, ...]: ...

    def writable(self, layer: str) -> bool: ...

    def ids(self) -> set[str]: ...

    def versions(self, item_id: str) -> list[tuple[str, int]]:
        """Every (layer, version) holding this item, in layer order."""
        ...

    def load(self, item_id: str, version: int, layer: str) -> T: ...

    def save(self, item: T, layer: str) -> None: ...

    def delete(self, item_id: str, version: int, layer: str) -> None: ...


class IStepStore(IVersionedStore[Step], Protocol):
    def find_by_role(self, role: str, variant: str | None = None) -> list[tuple[str, Step]]:
        """The latest version of every step that implements the role (and the variant, when
        given), per layer, as (layer, step) in `layers()` order. No precedence is applied
        and nothing is raised: an unreadable step is left out."""
        ...


class IStepCodec(Protocol):
    def decode(self, text: str) -> Step:
        """Parse a step document; raises InvalidStep listing every problem."""
        ...

    def encode(self, step: Step) -> str: ...


class IStepUsage(Protocol):
    def pinned_by(self, step_id: str, version: int) -> tuple[str, ...]:
        """Who pins this exact version; empty when nothing does."""
        ...

    def users(self, step_id: str) -> tuple[tuple[str, int], ...]:
        """(workflow version, step version) for every workflow file that uses the step."""
        ...


class ISharedSteps(Protocol):
    """The steps a person marked as shared; any other step used by one workflow is its own."""

    def marked(self, step_id: str) -> bool: ...

    def mark(self, step_id: str, layer: str) -> None: ...

    def unmark(self, step_id: str) -> None: ...


class ICapabilityProbe(Protocol):
    def installed(self) -> tuple[frozenset[str], frozenset[str]] | str:
        """(skills, agents) that are installed, or the reason they could not be listed."""
        ...
