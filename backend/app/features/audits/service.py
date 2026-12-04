"""Business logic service for site photo audits, material justification, and PDF exports."""

import logging
import math
from datetime import UTC, datetime
from typing import NoReturn
from uuid import UUID, uuid4

from fastapi import HTTPException, status

from app.features.audits import schemas as s
from app.features.audits.repository import AuditsRepository
from app.features.presets import schemas as ps
from app.features.presets.service import (
    COMMERCIAL_BAR_LENGTH_METERS,
    calculate_material_consumption,
)
from app.features.projects.schedule_calculator import calculate_project_schedule
from app.features.projects.schemas import ProjectResponse, ProjectScheduleSummaryResponse
from app.integrations.gemini_vision import (
    VisionAnalysisError,
    VisionAnalysisResult,
    VisionAnalyzer,
)
from app.integrations.pdf_generator import generate_audit_report_pdf

logger = logging.getLogger(__name__)
ALLOWED_IMAGE_MIME_TYPES: dict[str, str] = {
    "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
}
EXT_TO_MIME_TYPE: dict[str, str] = {
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
}


def _abort(code: int, detail: str) -> NoReturn:
    raise HTTPException(status_code=code, detail=detail)


def _accumulate_totals(
    result: ps.MaterialCalculationResult,
    totals: dict[str, ps.CalculatedMaterialBreakdown],
    steel_ml: dict[str, float],
) -> None:
    for key, mat in result.materials.items():
        prev = totals.get(key)
        totals[key] = ps.CalculatedMaterialBreakdown(
            net_quantity=round((prev.net_quantity if prev else 0.0) + mat.net_quantity, 4),
            gross_quantity=round((prev.gross_quantity if prev else 0.0) + mat.gross_quantity, 4),
        )
    for key, bar_req in result.steel_bars_12m.items():
        steel_ml[key] = steel_ml.get(key, 0.0) + bar_req.total_ml


def calculate_justified_materials(
    recipes: list[s.ProjectPresetRecipe], previous_progress: float, new_progress: float
) -> s.AuditMaterialsSummary:
    """Scale assigned project presets by progress delta and aggregate justified materials."""
    delta_pct = round(max(0.0, new_progress - previous_progress), 4)
    progress_delta = delta_pct / 100.0
    if progress_delta <= 0 or not recipes:
        return s.AuditMaterialsSummary(progress_delta_percentage=delta_pct)

    by_preset: list[ps.MaterialCalculationResult] = []
    totals: dict[str, ps.CalculatedMaterialBreakdown] = {}
    steel_ml: dict[str, float] = {}
    for item in recipes:
        scaled_qty = round(item.estimated_quantity * progress_delta, 4)
        if scaled_qty <= 0:
            continue
        custom = item.custom_waste_percentage
        waste = custom if custom is not None else item.preset.waste_percentage
        res = calculate_material_consumption(
            item.preset.model_copy(update={"waste_percentage": waste}), scaled_qty
        )
        by_preset.append(res)
        _accumulate_totals(res, totals, steel_ml)

    steel_bars = {
        k: ps.SteelBarRequirement(
            total_ml=round(ml, 4), commercial_bars_12m=math.ceil(ml / COMMERCIAL_BAR_LENGTH_METERS)
        )
        for k, ml in steel_ml.items()
    }
    return s.AuditMaterialsSummary(
        progress_delta_percentage=delta_pct, by_preset=by_preset,
        totals=totals, steel_bars_12m=steel_bars,
    )


class AuditsService:
    """Coordinates image validation, quota limits, vision analysis, materials, and PDFs."""

    def __init__(
        self,
        repository: AuditsRepository,
        vision_client: VisionAnalyzer,
        max_upload_size_mb: int = 5,
        max_monthly_audits: int = 20,
    ) -> None:
        self._repo = repository
        self._vision = vision_client
        self._max_upload_bytes = max_upload_size_mb * 1024 * 1024
        self._max_monthly_audits = max_monthly_audits

    def list_audits(self, project_id: UUID, user_id: str) -> list[s.AuditResponse]:
        """List chronological site audits for a project member."""
        self._require_access(project_id, user_id)
        return self._repo.list_audits(project_id)

    def create_audit(
        self, project_id: UUID, user_id: str, image_bytes: bytes, content_type: str | None
    ) -> s.AuditResponse:
        """Validate image & quota, store photo, run Gemini Vision, and persist materials."""
        project = self._require_access(project_id, user_id, require_architect=True)
        ext, mime_type = self._validate_image(image_bytes, content_type)
        self._enforce_monthly_quota(project_id)
        previous = self._repo.get_latest_completed_audit(project_id)
        prev_bytes, prev_mime = self._load_previous_photo(previous)
        audit_id = uuid4()
        storage_path = f"{project_id}/{audit_id}.{ext}"
        self._repo.upload_photo(storage_path, image_bytes, mime_type)

        context = f"{project.name} ({project.total_m2} m2, inicio {project.start_date})"
        vision = self._analyze_or_cleanup(
            storage_path, image_bytes, mime_type, prev_bytes, prev_mime, context
        )
        prev_pct = previous.progress_percentage if previous else None
        materials = calculate_justified_materials(
            self._repo.list_project_preset_recipes(project_id),
            prev_pct if prev_pct is not None else 0.0,
            vision.progress_percentage,
        )
        return self._repo.create_audit(s.AuditCreateRecord(
            id=audit_id, project_id=project_id, user_id=UUID(user_id),
            image_url=storage_path, previous_audit_id=previous.id if previous else None,
            progress_percentage=vision.progress_percentage,
            ai_observations=vision.format_summary(), calculated_materials_json=materials,
        ))

    def generate_report_pdf(self, project_id: UUID, audit_id: UUID, user_id: str) -> bytes:
        """Build a Spanish PDF progress and justified materials report for an audit."""
        project = self._require_access(project_id, user_id)
        audit = self._repo.get_audit(project_id, audit_id)
        if audit is None:
            _abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
        milestones = self._repo.list_milestones(project_id)
        summary = calculate_project_schedule(project.start_date, project.target_days, milestones)
        return generate_audit_report_pdf(
            project, audit, ProjectScheduleSummaryResponse.from_summary(summary)
        )

    def _require_access(
        self, project_id: UUID, user_id: str, require_architect: bool = False
    ) -> ProjectResponse:
        project = self._repo.get_project(project_id)
        if project is None:
            _abort(status.HTTP_404_NOT_FOUND, "Project not found.")
        role = self._repo.get_member_role(project_id, user_id)
        if role is None:
            _abort(status.HTTP_403_FORBIDDEN, "Project access denied.")
        if require_architect and role != "architect":
            _abort(status.HTTP_403_FORBIDDEN, "Architect role required.")
        return project

    def _validate_image(self, image_bytes: bytes, content_type: str | None) -> tuple[str, str]:
        mime = (content_type or "").split(";")[0].strip().lower()
        ext = ALLOWED_IMAGE_MIME_TYPES.get(mime)
        if ext is None:
            _abort(status.HTTP_400_BAD_REQUEST, "Unsupported MIME type. Use JPEG, PNG, or WebP.")
        if not image_bytes:
            _abort(status.HTTP_400_BAD_REQUEST, "Uploaded image file is empty.")
        if len(image_bytes) > self._max_upload_bytes:
            _abort(status.HTTP_413_CONTENT_TOO_LARGE, "Image exceeds maximum allowed size of 5 MB.")
        return ext, mime

    def _enforce_monthly_quota(self, project_id: UUID) -> None:
        month_start = datetime.now(tz=UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if self._repo.count_monthly_audits(project_id, month_start) >= self._max_monthly_audits:
            _abort(status.HTTP_429_TOO_MANY_REQUESTS, "Monthly audit limit reached.")

    def _load_previous_photo(self, previous: s.AuditResponse | None) -> tuple[bytes | None, str]:
        if previous is None or not previous.image_url:
            return None, "image/jpeg"
        ext = previous.image_url.rsplit(".", maxsplit=1)[-1].lower()
        mime = EXT_TO_MIME_TYPE.get(ext, "image/jpeg")
        return self._repo.download_photo(previous.image_url), mime

    def _analyze_or_cleanup(
        self, path: str, img: bytes, mime: str, prev: bytes | None, prev_mime: str, ctx: str
    ) -> VisionAnalysisResult:
        try:
            return self._vision.analyze_construction_progress(img, mime, prev, ctx, prev_mime)
        except VisionAnalysisError as exc:
            self._repo.delete_photo(path)
            logger.error("Vision analysis failed for %s: %s", path, exc)
            _abort(status.HTTP_502_BAD_GATEWAY, str(exc))
