"""Pydantic schemas for site audits, material justification, and PDF exports."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.features.presets.schemas import (
    CalculatedMaterialBreakdown,
    MaterialCalculationResult,
    MeshPanelRequirement,
    PresetBase,
    SteelBarRequirement,
)

AuditStatus = Literal["processing", "completed", "failed"]


class AuditMaterialsSummary(BaseModel):
    """Justified theoretical materials calculated from per-category progress deltas."""

    progress_delta_percentage: float = Field(default=0.0, ge=0, le=100)
    category_progress: dict[str, float] = Field(default_factory=dict)
    category_deltas: dict[str, float] = Field(default_factory=dict)
    by_preset: list[MaterialCalculationResult] = Field(default_factory=list)
    totals: dict[str, CalculatedMaterialBreakdown] = Field(default_factory=dict)
    steel_bars_12m: dict[str, SteelBarRequirement] = Field(default_factory=dict)
    mesh_panels: dict[str, MeshPanelRequirement] = Field(default_factory=dict)


class ProjectPresetRecipe(BaseModel):
    """Project preset assignment joined with its base recipe definition."""

    id: UUID
    project_id: UUID
    preset_id: UUID
    estimated_quantity: float = Field(gt=0)
    custom_waste_percentage: float | None = Field(default=None, ge=0, le=100)
    preset: PresetBase


class AuditCreateRecord(BaseModel):
    """Validated audit payload persisted to the database."""

    id: UUID
    project_id: UUID
    user_id: UUID
    image_url: str
    previous_audit_id: UUID | None = None
    progress_percentage: float = Field(ge=0, le=100)
    ai_observations: str
    calculated_materials_json: AuditMaterialsSummary
    audit_date: date = Field(default_factory=date.today)
    status: AuditStatus = "completed"


class AuditResponse(BaseModel):
    """Audit representation returned by API endpoints."""

    id: UUID
    project_id: UUID
    user_id: UUID
    image_url: str
    previous_audit_id: UUID | None = None
    progress_percentage: float | None = Field(default=None, ge=0, le=100)
    ai_observations: str | None = None
    calculated_materials_json: AuditMaterialsSummary = Field(default_factory=AuditMaterialsSummary)
    audit_date: date | None = None
    status: AuditStatus
    created_at: datetime
    updated_at: datetime | None = None
