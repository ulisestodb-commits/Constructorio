"""Pure schedule calculation and cycle-detection engine for project milestones."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Literal, Protocol
from uuid import UUID

from fastapi import HTTPException, status

ScheduleStatus = Literal["on_track", "at_risk", "delayed"]
AT_RISK_MAX_DELAY_DAYS = 5


class MilestoneScheduleInput(Protocol):
    """Minimal milestone contract required by the pure schedule engine."""

    id: UUID
    target_day: int
    depends_on_milestone_id: UUID | None
    status: str
    completed_at: datetime | None


@dataclass(frozen=True)
class MilestoneScheduleProjection:
    """Computed dates and delay propagation values for a single milestone."""

    milestone_id: UUID
    planned_date: date
    projected_date: date
    delay_days: int
    inherited_delay_days: int
    effective_delay_days: int


@dataclass(frozen=True)
class ProjectScheduleSummary:
    """Aggregated schedule projection for an entire construction project."""

    planned_end_date: date
    projected_end_date: date
    overall_delay_days: int
    schedule_status: ScheduleStatus
    milestone_projections: dict[UUID, MilestoneScheduleProjection]


def validate_no_dependency_cycle(
    milestones: Sequence[MilestoneScheduleInput],
    milestone_id: UUID | None,
    new_parent_id: UUID | None,
) -> None:
    """Raise HTTP 400 if linking milestone_id -> new_parent_id creates a cycle."""
    if new_parent_id is None:
        return
    if milestone_id is not None and new_parent_id == milestone_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Circular milestone dependency detected: a milestone cannot depend on itself.",
        )

    parent_by_id: dict[UUID, UUID | None] = {
        item.id: item.depends_on_milestone_id for item in milestones
    }
    visited: set[UUID] = set()
    cursor: UUID | None = new_parent_id

    while cursor is not None:
        if milestone_id is not None and cursor == milestone_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Circular milestone dependency detected.",
            )
        if cursor in visited:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Circular milestone dependency detected.",
            )
        visited.add(cursor)
        cursor = parent_by_id.get(cursor)


def _compute_own_delay_days(
    milestone: MilestoneScheduleInput,
    planned_date: date,
    ref_date: date,
) -> int:
    """Compute a milestone's own positive delay in days."""
    if milestone.status == "completed":
        if milestone.completed_at is None:
            return 0
        return max(0, (milestone.completed_at.date() - planned_date).days)
    if ref_date > planned_date:
        return (ref_date - planned_date).days
    return 0


def _resolve_schedule_status(overall_delay_days: int) -> ScheduleStatus:
    """Classify overall project schedule health from total delay days."""
    if overall_delay_days <= 0:
        return "on_track"
    if overall_delay_days <= AT_RISK_MAX_DELAY_DAYS:
        return "at_risk"
    return "delayed"


def _project_milestone_recursive(
    milestone_id: UUID,
    by_id: dict[UUID, MilestoneScheduleInput],
    dates: tuple[date, date],
    cache: dict[UUID, MilestoneScheduleProjection],
    visiting: set[UUID],
) -> MilestoneScheduleProjection:
    """Evaluate a milestone and propagate upstream delays without revisiting nodes."""
    if milestone_id in cache:
        return cache[milestone_id]
    if milestone_id in visiting:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Circular milestone dependency detected.",
        )
    visiting.add(milestone_id)
    milestone = by_id[milestone_id]
    start_date, ref_date = dates
    planned_date = start_date + timedelta(days=milestone.target_day)
    own_delay = _compute_own_delay_days(milestone, planned_date, ref_date)
    parent_id = milestone.depends_on_milestone_id
    raw_inherited = (
        _project_milestone_recursive(parent_id, by_id, dates, cache, visiting).effective_delay_days
        if parent_id is not None and parent_id in by_id
        else 0
    )
    if milestone.status == "completed":
        effective, inherited = own_delay, (0 if own_delay == 0 else raw_inherited)
    else:
        effective, inherited = max(own_delay, raw_inherited), raw_inherited
    visiting.remove(milestone_id)
    projection = MilestoneScheduleProjection(
        milestone_id=milestone_id, planned_date=planned_date,
        projected_date=planned_date + timedelta(days=effective),
        delay_days=own_delay, inherited_delay_days=inherited, effective_delay_days=effective,
    )
    cache[milestone_id] = projection
    return projection


def _compute_active_frontier_delay(
    milestones: Sequence[MilestoneScheduleInput],
    projections: dict[UUID, MilestoneScheduleProjection],
) -> int:
    """Compute current net delay from active milestones and terminal completed ones."""
    superseded_ids = {
        m.depends_on_milestone_id
        for m in milestones
        if m.status == "completed" and m.depends_on_milestone_id is not None
    }
    frontier = [
        projections[m.id].effective_delay_days
        for m in milestones
        if m.status != "completed" or m.id not in superseded_ids
    ]
    return max(frontier, default=0)


def calculate_project_schedule(
    start_date: date,
    target_days: int,
    milestones: Sequence[MilestoneScheduleInput],
    reference_date: date | None = None,
) -> ProjectScheduleSummary:
    """Calculate planned dates, cascaded milestone delays, and overall project end date."""
    ref_date = reference_date or date.today()
    by_id: dict[UUID, MilestoneScheduleInput] = {item.id: item for item in milestones}
    cache: dict[UUID, MilestoneScheduleProjection] = {}
    visiting: set[UUID] = set()
    for milestone in milestones:
        _project_milestone_recursive(milestone.id, by_id, (start_date, ref_date), cache, visiting)

    planned_end_date = start_date + timedelta(days=target_days)
    overall_delay_days = _compute_active_frontier_delay(milestones, cache)
    projected_end_date = planned_end_date + timedelta(days=overall_delay_days)

    return ProjectScheduleSummary(
        planned_end_date=planned_end_date,
        projected_end_date=projected_end_date,
        overall_delay_days=overall_delay_days,
        schedule_status=_resolve_schedule_status(overall_delay_days),
        milestone_projections=cache,
    )
