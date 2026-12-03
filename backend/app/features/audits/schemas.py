"""Pydantic schemas for site audits, AI comparisons, and material usage."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

AuditStatus = Literal["processing", "completed", "failed"]


class AuditsModuleStatus(BaseModel):
    """Module health response for audits vertical slice."""

    module: str
    user_id: str


class CalculatedMaterialItem(BaseModel):
    """Calculated material volume including waste factor."""

    material_name: str
    unit: str
    net_quantity: float = Field(ge=0)
    gross_quantity: float = Field(ge=0)


class AuditSummary(BaseModel):
    """Minimal audit representation for scaffolding."""

    id: UUID
    project_id: UUID
    user_id: UUID
    image_url: str
    previous_audit_id: UUID | None = None
    progress_percentage: float | None = Field(default=None, ge=0, le=100)
    ai_observations: str | None = None
    calculated_materials_json: list[CalculatedMaterialItem] = Field(default_factory=list)
    status: AuditStatus
    created_at: datetime
