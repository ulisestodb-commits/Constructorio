"""Pydantic schemas for projects and milestones."""

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

ValidationType = Literal["ai_visual", "manual_checklist"]


class ProjectsModuleStatus(BaseModel):
    """Module health response for projects vertical slice."""

    module: str
    user_id: str


class ProjectSummary(BaseModel):
    """Minimal project representation for scaffolding."""

    id: UUID
    user_id: UUID
    name: str
    total_m2: float = Field(gt=0)
    start_date: date
    target_days: int = Field(gt=0)
    status: str


class MilestoneSummary(BaseModel):
    """Minimal milestone representation for scaffolding."""

    id: UUID
    project_id: UUID
    user_id: UUID
    name: str
    target_day: int = Field(gt=0)
    depends_on_milestone_id: UUID | None = None
    validation_type: ValidationType
    status: str
    completed_at: datetime | None = None
