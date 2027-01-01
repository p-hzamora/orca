from orca_planner.bounded_context.planning.domain.entities.event import TaskEvent
from orca_planner.utils import FrozenObject


class EventDto(FrozenObject):
    at: str
    kind: str
    node: str | None = None
    detail: dict[str, str] = {}

    def to_task_event(self) -> TaskEvent:
        """The domain event with its original time kept."""
        return TaskEvent(kind=self.kind, node=self.node, detail=dict(self.detail), at=self.at)


class EventLogDto(FrozenObject):
    task_id: str
    events: tuple[EventDto, ...]
