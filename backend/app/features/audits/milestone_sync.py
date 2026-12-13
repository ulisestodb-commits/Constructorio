"""Automatic synchronization from visual site audits to Obra Gris project milestones."""

from collections.abc import Callable
from datetime import UTC, date, datetime, time
from uuid import UUID

from app.features.projects.schedule_calculator import calculate_project_schedule
from app.features.projects.schemas import MilestoneRecord, MilestoneStatus, ProjectResponse

MilestoneStatusUpdater = Callable[
    [UUID, UUID, MilestoneStatus, datetime | None, float | None], MilestoneRecord
]

MILESTONE_CATEGORY_MAP: dict[int, tuple[str, ...]] = {
    0: ("foundations",),
    1: ("structure", "masonry"),
    2: ("roofing",),
    4: ("subfloors",),
    5: ("plastering",),
}


def _resolve_next_milestone_state(
    target: MilestoneRecord, pcts: list[float], allow_downgrade: bool
) -> tuple[MilestoneStatus, float] | None:
    """Compute next (status, progress_percentage) from visual category percentages."""
    if target.status == "completed" and not allow_downgrade:
        return None
    avg_pct = round(sum(pcts) / len(pcts), 1)
    if all(p >= 90.0 for p in pcts):
        next_status: MilestoneStatus = "completed"
        next_pct = 100.0
    elif any(p >= 10.0 for p in pcts):
        next_status = "in_progress"
        next_pct = avg_pct
    else:
        next_status = "pending" if allow_downgrade else target.status
        next_pct = 0.0 if allow_downgrade else target.progress_percentage
    if not allow_downgrade:
        next_pct = max(target.progress_percentage, next_pct)
    if next_status == target.status and abs(next_pct - target.progress_percentage) < 0.01:
        return None
    return next_status, next_pct


def _apply_manual_milestone_updates(
    project_id: UUID,
    updated: list[MilestoneRecord],
    manual_updates: dict[UUID, float] | None,
    completion_dt: datetime,
    update_fn: MilestoneStatusUpdater,
) -> list[MilestoneRecord]:
    """Apply explicit architect percentage updates to project milestones safely."""
    if not manual_updates:
        return updated
    by_id = {m.id: m for m in updated}
    result = list(updated)
    for milestone_id, raw_pct in manual_updates.items():
        target = by_id.get(milestone_id)
        if target is None:
            continue
        pct = round(raw_pct, 2)
        if pct >= 100.0:
            next_status: MilestoneStatus = "completed"
            dt: datetime | None = target.completed_at or completion_dt
        elif pct > 0.0:
            next_status, dt = "in_progress", None
        else:
            next_status, dt = "pending", None
        if next_status == target.status and abs(pct - target.progress_percentage) < 0.01:
            continue
        saved = update_fn(project_id, target.id, next_status, dt, pct)
        result = [saved if m.id == saved.id else m for m in result]
    return result


def sync_milestones_from_audit(
    project: ProjectResponse,
    milestones: list[MilestoneRecord],
    effective_progress: dict[str, float],
    audit_date: date,
    update_fn: MilestoneStatusUpdater,
    allow_downgrade: bool = False,
    manual_updates: dict[UUID, float] | None = None,
) -> None:
    """Sync Obra Gris milestones and apply explicit non-visual milestone progress updates."""
    grey = [m for m in milestones if m.phase == "obra_gris"] or milestones
    completion_dt = datetime.combine(audit_date, time(12, 0), tzinfo=UTC)
    updated: list[MilestoneRecord] = list(milestones)
    if project.project_type != "remodelacion":
        for idx, categories in MILESTONE_CATEGORY_MAP.items():
            if idx >= len(grey):
                continue
            target = grey[idx]
            pcts = [effective_progress.get(cat, 0.0) for cat in categories]
            resolved = _resolve_next_milestone_state(target, pcts, allow_downgrade)
            if resolved is None:
                continue
            next_status, next_pct = resolved
            dt = (target.completed_at or completion_dt) if next_status == "completed" else None
            saved = update_fn(project.id, target.id, next_status, dt, next_pct)
            updated = [saved if m.id == saved.id else m for m in updated]
    updated = _apply_manual_milestone_updates(
        project.id, updated, manual_updates, completion_dt, update_fn
    )
    calculate_project_schedule(
        project.start_date, project.target_days, updated, reference_date=audit_date
    )
