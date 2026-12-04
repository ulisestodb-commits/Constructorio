"""Automatic synchronization from visual site audits to Obra Gris project milestones."""

from collections.abc import Callable
from datetime import UTC, date, datetime, time
from uuid import UUID

from app.features.projects.schedule_calculator import calculate_project_schedule
from app.features.projects.schemas import MilestoneRecord, MilestoneStatus, ProjectResponse

CATEGORY_MILESTONE_ORDER: dict[str, int] = {
    "foundations": 0,
    "structure": 1,
    "masonry": 2,
    "roofing": 3,
    "subfloors": 4,
    "plastering": 5,
}


def sync_milestones_from_audit(
    project: ProjectResponse,
    milestones: list[MilestoneRecord],
    effective_progress: dict[str, float],
    audit_date: date,
    update_fn: Callable[[UUID, MilestoneStatus, datetime | None], MilestoneRecord],
) -> None:
    """Advance Obra Gris milestones from visual progress without overwriting completed ones."""
    grey = [m for m in milestones if m.phase == "obra_gris"] or milestones
    completion_dt = datetime.combine(audit_date, time(12, 0), tzinfo=UTC)
    updated: list[MilestoneRecord] = list(milestones)
    for cat, idx in CATEGORY_MILESTONE_ORDER.items():
        if idx >= len(grey) or grey[idx].status == "completed":
            continue
        target = grey[idx]
        pct = effective_progress.get(cat, 0.0)
        if pct >= 90.0:
            saved = update_fn(target.id, "completed", completion_dt)
        elif pct >= 10.0 and target.status == "pending":
            saved = update_fn(target.id, "in_progress", None)
        else:
            continue
        updated = [saved if m.id == saved.id else m for m in updated]
    calculate_project_schedule(
        project.start_date, project.target_days, updated, reference_date=audit_date
    )
