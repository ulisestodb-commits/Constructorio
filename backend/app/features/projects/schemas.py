"""Pydantic schemas for projects, milestones, schedule projections, and project presets."""

from datetime import UTC, date, datetime, time
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints, field_validator

from app.features.presets import schemas as ps
from app.features.projects import materials_projection as mp
from app.features.projects import schedule_calculator as sc
from app.features.projects.default_milestones import MilestonePhase, ProjectType, ValidationType

ProjectStatus = Literal["active", "paused", "completed", "archived"]
MilestoneStatus = Literal["pending", "in_progress", "completed"]
ProjectRole = Literal["architect", "builder", "client"]


ProjectName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=150)]


class ProjectCreateRequest(BaseModel):
    """Payload to create a new construction project."""
    name: ProjectName
    total_m2: float = Field(gt=0)
    start_date: date
    target_days: int = Field(gt=0, le=3650)
    project_type: ProjectType = "obra_nueva"
    auto_populate_milestones: bool = True

class ProjectUpdateRequest(BaseModel):
    """Partial payload to update a project's base metadata."""
    name: ProjectName | None = None
    total_m2: float | None = Field(default=None, gt=0)
    start_date: date | None = None
    target_days: int | None = Field(default=None, gt=0, le=3650)
    status: ProjectStatus | None = None

class ProjectResponse(BaseModel):
    """Base project representation returned in list and update endpoints."""
    id: UUID
    user_id: UUID
    name: str
    total_m2: float = Field(gt=0)
    start_date: date
    target_days: int = Field(gt=0)
    project_type: ProjectType = "obra_nueva"
    status: ProjectStatus
    created_at: datetime | None = None
    updated_at: datetime | None = None


class MilestoneRecord(BaseModel):
    """Persisted milestone record from the database."""
    id: UUID
    project_id: UUID
    user_id: UUID
    name: str
    target_day: int = Field(gt=0)
    depends_on_milestone_id: UUID | None = None
    validation_type: ValidationType
    phase: MilestonePhase = "obra_gris"
    status: MilestoneStatus
    progress_percentage: float = Field(default=0.0, ge=0, le=100)
    completed_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None

class MilestoneCreateRequest(BaseModel):
    """Payload to add a custom milestone to a project."""
    name: str = Field(min_length=2, max_length=150)
    target_day: int = Field(gt=0, le=3650)
    depends_on_milestone_id: UUID | None = None
    validation_type: ValidationType = "manual_checklist"
    phase: MilestonePhase = "obra_gris"
    progress_percentage: float = Field(default=0.0, ge=0, le=100)

class MilestoneUpdateRequest(BaseModel):
    """Partial payload to update a project milestone."""
    name: str | None = Field(default=None, min_length=2, max_length=150)
    target_day: int | None = Field(default=None, gt=0, le=3650)
    depends_on_milestone_id: UUID | None = None
    validation_type: ValidationType | None = None
    phase: MilestonePhase | None = None
    status: MilestoneStatus | None = None
    progress_percentage: float | None = Field(default=None, ge=0, le=100)
    completed_at: datetime | None = None

    @field_validator("completed_at", mode="before")
    @classmethod
    def coerce_completed_at(cls, value: object) -> object:
        """Accept YYYY-MM-DD date strings or date objects and normalize to UTC noon."""
        if isinstance(value, str) and len(value) == 10 and value[4] == "-" and value[7] == "-":
            return datetime.combine(date.fromisoformat(value), time(12, 0), tzinfo=UTC)
        if isinstance(value, date) and not isinstance(value, datetime):
            return datetime.combine(value, time(12, 0), tzinfo=UTC)
        return value


class EnrichedMilestoneResponse(MilestoneRecord):
    """Milestone enriched with planned date, cascaded projection, and delay metrics."""

    planned_date: date
    projected_date: date
    delay_days: int = Field(ge=0)
    inherited_delay_days: int = Field(ge=0)
    effective_delay_days: int = Field(ge=0)

    @classmethod
    def from_projection(
        cls, record: MilestoneRecord, projection: sc.MilestoneScheduleProjection
    ) -> "EnrichedMilestoneResponse":
        """Combine a milestone record with its computed schedule projection."""
        return cls(
            **record.model_dump(),
            planned_date=projection.planned_date,
            projected_date=projection.projected_date,
            delay_days=projection.delay_days,
            inherited_delay_days=projection.inherited_delay_days,
            effective_delay_days=projection.effective_delay_days,
        )


class ProjectPresetCreateRequest(BaseModel):
    """Payload to assign a construction preset to a project."""
    preset_id: UUID
    estimated_quantity: float = Field(gt=0)
    custom_waste_percentage: float | None = Field(default=None, ge=0, le=100)

class ProjectPresetUpdateRequest(BaseModel):
    """Partial payload to update a project preset assignment."""
    estimated_quantity: float | None = Field(default=None, gt=0)
    custom_waste_percentage: float | None = Field(default=None, ge=0, le=100)

class ProjectPresetResponse(BaseModel):
    """Project-preset link returned by the API."""

    id: UUID
    project_id: UUID
    preset_id: UUID
    estimated_quantity: float = Field(gt=0)
    custom_waste_percentage: float | None = Field(default=None, ge=0, le=100)
    effective_waste_percentage: float | None = Field(default=None, ge=0, le=100)
    preset_name: str | None = None
    preset_category: ps.PresetCategory | None = None
    preset_unit: str | None = None
    calculated_materials: ps.MaterialCalculationResult | None = None
    created_at: datetime | None = None


class ProjectScheduleSummaryResponse(BaseModel):
    """Global schedule health and end-date projection for a project."""

    planned_end_date: date
    projected_end_date: date
    overall_delay_days: int = Field(ge=0)
    schedule_status: sc.ScheduleStatus

    @classmethod
    def from_summary(cls, summary: sc.ProjectScheduleSummary) -> "ProjectScheduleSummaryResponse":
        """Build response schema from a pure ProjectScheduleSummary."""
        return cls(
            planned_end_date=summary.planned_end_date,
            projected_end_date=summary.projected_end_date,
            overall_delay_days=summary.overall_delay_days,
            schedule_status=summary.schedule_status,
        )


class ProjectDetailResponse(ProjectResponse):
    """Detailed project view with enriched milestones, presets, and schedule summary."""

    milestones: list[EnrichedMilestoneResponse]
    project_presets: list[ProjectPresetResponse]
    schedule_summary: ProjectScheduleSummaryResponse
    projected_materials: ps.ProjectMaterialsSummary = Field(
        default_factory=ps.ProjectMaterialsSummary
    )
    global_progress_percentage: float = Field(default=0.0, ge=0, le=100)

    @classmethod
    def assemble(
        cls, project: ProjectResponse, milestones: list[MilestoneRecord],
        presets: list[ProjectPresetResponse], summary: sc.ProjectScheduleSummary,
        latest_audit_progress: float | None = None,
    ) -> "ProjectDetailResponse":
        """Assemble full ProjectDetailResponse from raw records and schedule summary."""
        enriched = [
            EnrichedMilestoneResponse.from_projection(m, summary.milestone_projections[m.id])
            for m in milestones
        ]
        return cls(
            **project.model_dump(), milestones=enriched, project_presets=presets,
            schedule_summary=ProjectScheduleSummaryResponse.from_summary(summary),
            projected_materials=mp.summarize_project_materials(presets, milestones),
            global_progress_percentage=mp.calculate_global_progress(
                milestones, latest_audit_progress, project.project_type
            ),
        )
