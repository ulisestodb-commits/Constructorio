"""Pydantic schemas for consolidated project PDF report data."""

from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.features.projects.default_milestones import ProjectType
from app.features.projects.materials_projection import ProjectMaterialsSummary
from app.features.projects.schemas import (
    EnrichedMilestoneResponse,
    ProjectScheduleSummaryResponse,
)


class ReportAuditItem(BaseModel):
    """Single site audit entry prepared for Historia Clínica PDF rendering."""

    id: UUID
    audit_date: date
    created_at: datetime
    ai_observations: str
    has_photo: bool
    image_data_url: str | None = None


class ProjectReportDataResponse(BaseModel):
    """Consolidated real-time project metrics, milestones, materials, and timeline."""

    project_id: UUID
    name: str
    project_type: ProjectType = "obra_nueva"
    total_m2: float = Field(gt=0)
    start_date: date
    target_days: int = Field(gt=0)
    generated_at: date
    global_progress_percentage: float = Field(ge=0, le=100)
    obra_gris_pct: float = Field(ge=0, le=100)
    terminaciones_pct: float = Field(ge=0, le=100)
    schedule_summary: ProjectScheduleSummaryResponse
    milestones: list[EnrichedMilestoneResponse] = Field(default_factory=list)
    projected_materials: ProjectMaterialsSummary = Field(default_factory=ProjectMaterialsSummary)
    audits: list[ReportAuditItem] = Field(default_factory=list)
