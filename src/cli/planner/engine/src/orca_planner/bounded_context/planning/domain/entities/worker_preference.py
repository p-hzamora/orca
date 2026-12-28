"""Who a step would like to run it: a model id and an effort level. A suggestion only."""

from dataclasses import dataclass

from orca_planner.bounded_context.planning.domain.entities.worker_model import WorkerModel


@dataclass(frozen=True, slots=True, kw_only=True)
class WorkerPreference:
    """A declared worker suggestion.

    `agent` is a read-only legacy field kept so tasks stored before this change
    load and save without loss (FR-13). It never selects a model; no new code sets it
    except the lossless input mapping (see D-N2).
    """

    model: str | None = None
    effort: str | None = None
    agent: str | None = None


def edited_preference(
    current: WorkerPreference | None, model: str | None, effort: str | None
) -> WorkerPreference | None:
    """The preference with each given value replaced; None keeps it and "" clears it.

    A new model drops the effort chosen for the old one, and clearing the model clears both,
    unless an effort is given too.

    Raises:
        UnknownWorkerModel: If the model has no known agent prefix.
    """
    kept_model = current.model if current else None
    kept_effort = current.effort if current else None
    chosen = kept_model
    if model is not None:
        chosen = WorkerModel.parse(model).id if model.strip() else None
    if chosen != kept_model:
        kept_effort = None
    level = kept_effort if effort is None else (effort.strip() or None)
    if chosen is None and level is None:
        return None
    return WorkerPreference(model=chosen, effort=level)


def with_default(
    declared: WorkerPreference | None, default: WorkerPreference | None
) -> WorkerPreference | None:
    """The declared worker, or the project default when it names no model.

    A declared effort without a model keeps its effort and takes the default model.
    A legacy `agent` on the declaration is carried into the result, so the
    `MissingWorkerModel` message can still name it.
    """
    if default is None or (declared is not None and declared.model is not None):
        return declared
    effort = declared.effort if declared is not None and declared.effort else default.effort
    return WorkerPreference(
        model=default.model, effort=effort, agent=declared.agent if declared else None
    )
