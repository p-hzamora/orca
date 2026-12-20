"""What importing one store into another would do, shared by the preview and the import."""

from collections.abc import Callable
from dataclasses import dataclass

from orca_planner.bounded_context.planning.domain.repositories.i_store_source import (
    IStoreSource,
    SourcePlan,
    SourceTask,
)
from orca_planner.bounded_context.planning.domain.services.store_import import (
    StoreImportPlanner,
    Verdict,
)


@dataclass(frozen=True, slots=True)
class StoreImportAnalysis:
    plans: tuple[SourcePlan, ...]
    tasks: tuple[SourceTask, ...]
    verdicts: tuple[Verdict, ...]  # plans first, then tasks, each in source order


async def analyse_store_import(
    source: IStoreSource, target: IStoreSource, project_key: Callable[[str], str]
) -> StoreImportAnalysis:
    plans = await source.plans()
    tasks = await source.tasks()
    existing = [
        *(p.record for p in await target.plans()),
        *(t.record for t in await target.tasks()),
    ]
    origin = source.source_project
    verdicts = StoreImportPlanner.classify(
        [*(p.record for p in plans), *(t.record for t in tasks)],
        existing,
        project_key,
        source_project=origin.display if origin else None,
    )
    return StoreImportAnalysis(plans=plans, tasks=tasks, verdicts=verdicts)


def summarise(analysis: StoreImportAnalysis, source: IStoreSource) -> dict[str, int]:
    """Counts shared by both handlers; `skipped` counts clashing records."""
    counts = {"plans_new": 0, "plans_unchanged": 0, "tasks_new": 0, "tasks_unchanged": 0}
    for verdict in analysis.verdicts:
        if verdict.outcome == "new":
            counts[f"{verdict.kind}s_new"] += 1
        elif verdict.outcome == "unchanged":
            counts[f"{verdict.kind}s_unchanged"] += 1
    new_tasks = {v.id for v in analysis.verdicts if v.kind == "task" and v.outcome == "new"}
    unassigned = sum(
        1
        for t in analysis.tasks
        if t.task.id in new_tasks and t.task.project is None and source.source_project is None
    )
    counts["unassigned_tasks"] = unassigned
    counts["events"] = sum(len(t.events) for t in analysis.tasks if t.task.id in new_tasks)
    return counts
