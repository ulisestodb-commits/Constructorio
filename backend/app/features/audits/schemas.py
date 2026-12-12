"""Pydantic schemas for site audits, material justification, and PDF exports."""

import json
from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import AliasChoices, BaseModel, Field, field_validator

from app.features.presets.schemas import (
    CalculatedMaterialBreakdown,
    MaterialCalculationResult,
    MeshPanelRequirement,
    PresetBase,
    SteelBarRequirement,
)
from app.integrations.gemini_vision import CATEGORY_ALIASES, PRESET_CATEGORY_KEYS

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
    image_url: str | None = None
    previous_audit_id: UUID | None = None
    progress_percentage: float = Field(ge=0, le=100)
    ai_observations: str
    calculated_materials_json: AuditMaterialsSummary
    audit_date: date = Field(default_factory=date.today)
    status: AuditStatus = "completed"


class AuditUpdateRequest(BaseModel):
    """Partial payload for architect verification/correction of a site audit."""

    audit_date: date | None = None
    ai_summary: str | None = Field(
        default=None,
        min_length=1,
        validation_alias=AliasChoices("ai_summary", "ai_observations"),
    )
    category_progress: dict[str, float] | None = None
    milestone_progress_updates: dict[UUID, float] | None = None

    @field_validator("category_progress")
    @classmethod
    def validate_partial_category_progress(
        cls, value: dict[str, float] | None
    ) -> dict[str, float] | None:
        """Validate canonical/alias category keys and 0..100 bounds without zeroing omitted keys."""
        if value is None:
            return None
        parsed: dict[str, float] = {}
        allowed = set(PRESET_CATEGORY_KEYS)
        for raw_key, raw_val in value.items():
            cleaned = raw_key.strip().lower()
            key = CATEGORY_ALIASES.get(cleaned, cleaned)
            if key not in allowed:
                raise ValueError(f"Unsupported category_progress key: {raw_key}")
            pct = float(raw_val)
            if pct < 0.0 or pct > 100.0:
                raise ValueError(f"Category progress for '{key}' must be between 0 and 100.")
            parsed[key] = round(pct, 2)
        return parsed

    @field_validator("milestone_progress_updates")
    @classmethod
    def validate_milestone_progress_updates(
        cls, value: dict[UUID, float] | None
    ) -> dict[UUID, float] | None:
        """Validate explicit milestone progress overrides within 0..100."""
        if value is None:
            return None
        validated: dict[UUID, float] = {}
        for mid, raw_val in value.items():
            pct = float(raw_val)
            if pct < 0.0 or pct > 100.0:
                raise ValueError(f"Milestone progress for '{mid}' must be between 0 and 100.")
            validated[mid] = round(pct, 2)
        return validated


class AuditUpdateRecord(BaseModel):
    """Recalculated audit fields persisted after an architect edit."""

    audit_date: date
    previous_audit_id: UUID | None = None
    progress_percentage: float = Field(ge=0, le=100)
    ai_observations: str
    calculated_materials_json: AuditMaterialsSummary


class AuditPreviewResponse(BaseModel):
    """Suggested technical log and category progress returned without persisting."""

    ai_summary: str
    category_progress: dict[str, int] = Field(default_factory=dict)


class AuditResponse(BaseModel):
    """Audit representation returned by API endpoints."""

    id: UUID
    project_id: UUID
    user_id: UUID
    image_url: str | None = None
    previous_audit_id: UUID | None = None
    progress_percentage: float | None = Field(default=None, ge=0, le=100)
    ai_observations: str | None = None
    calculated_materials_json: AuditMaterialsSummary = Field(default_factory=AuditMaterialsSummary)
    audit_date: date | None = None
    status: AuditStatus
    created_at: datetime
    updated_at: datetime | None = None


ALLOWED_MIME: dict[str, str] = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
EXT_TO_MIME: dict[str, str] = {
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
}


def validate_upload_image(
    image_bytes: bytes, content_type: str | None, max_bytes: int
) -> tuple[str, str]:
    """Validate uploaded photo MIME type and size, raising ValueError/OverflowError on error."""
    mime = (content_type or "").split(";")[0].strip().lower()
    ext = ALLOWED_MIME.get(mime)
    if ext is None:
        raise ValueError("Tipo MIME no soportado. Usá JPEG, PNG o WebP.")
    if not image_bytes:
        raise ValueError("El archivo de imagen está vacío.")
    if len(image_bytes) > max_bytes:
        raise OverflowError("La imagen supera el máximo de 5 MB.")
    return ext, mime


def parse_manual_audit_inputs(
    ai_summary: str | None,
    raw_categories: str | None,
    previous_categories: dict[str, float] | None,
    has_photo: bool = False,
) -> tuple[str, dict[str, float]]:
    """Validate summary and merge optional category_progress onto previous baseline."""
    summary = (ai_summary or "").strip()
    if not summary:
        if not has_photo:
            raise ValueError("Ingresá el parte técnico o adjuntá una foto.")
        summary = "Registro fotográfico de obra."
    parsed: dict[str, float] | None = None
    if raw_categories is not None and raw_categories.strip():
        decoded: object = json.loads(raw_categories)
        if not isinstance(decoded, dict):
            raise ValueError("category_progress debe ser un objeto JSON válido.")
        parsed = AuditUpdateRequest.validate_partial_category_progress(decoded)
    merged = {key: 0.0 for key in PRESET_CATEGORY_KEYS}
    if previous_categories:
        prev = AuditUpdateRequest.validate_partial_category_progress(previous_categories)
        merged.update(prev or {})
    if parsed:
        merged.update(parsed)
    return summary, merged


def parse_milestone_progress_updates(raw: str | None) -> dict[UUID, float] | None:
    """Parse and validate an optional JSON map of {milestone_id: progress_percentage}."""
    if raw is None or not raw.strip():
        return None
    decoded: object = json.loads(raw)
    if not isinstance(decoded, dict):
        raise ValueError("milestone_progress_updates debe ser un objeto JSON válido.")
    parsed: dict[UUID, float] = {UUID(str(k)): float(v) for k, v in decoded.items()}
    return AuditUpdateRequest.validate_milestone_progress_updates(parsed)
