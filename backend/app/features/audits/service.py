"""Business logic service for site photo audits, material justification, and PDF exports."""

import logging
from datetime import UTC, date, datetime
from typing import NoReturn
from uuid import UUID, uuid4

from fastapi import HTTPException, status

from app.features.audits import schemas as s
from app.features.audits.materials_calculator import (
    OBRA_GRIS_WEIGHTS,
    apply_monotonic_progress,
    calculate_justified_materials,
    calculate_obra_gris_progress,
)
from app.features.audits.milestone_sync import sync_milestones_from_audit
from app.features.audits.repository import AuditsRepository, AuditStorageError
from app.features.projects.schedule_calculator import calculate_project_schedule
from app.features.projects.schemas import ProjectResponse, ProjectScheduleSummaryResponse
from app.integrations.gemini_vision import (
    VisionAnalysisError,
    VisionAnalysisResult,
    VisionAnalyzer,
)
from app.integrations.pdf_generator import generate_audit_report_pdf

logger = logging.getLogger(__name__)
ALLOWED_MIME: dict[str, str] = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
EXT_TO_MIME: dict[str, str] = {
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
}
__all__ = [
    "AuditsService",
    "OBRA_GRIS_WEIGHTS",
    "calculate_justified_materials",
    "calculate_obra_gris_progress",
]


def _abort(code: int, detail: str) -> NoReturn:
    raise HTTPException(status_code=code, detail=detail)


class AuditsService:
    """Coordinates image validation, quota limits, vision analysis, materials, and PDFs."""

    def __init__(
        self, repository: AuditsRepository, vision_client: VisionAnalyzer,
        max_upload_size_mb: int = 5, max_monthly_audits: int = 20,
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
        self, project_id: UUID, user_id: str, image_bytes: bytes, content_type: str | None,
        audit_date: date | None = None,
    ) -> s.AuditResponse:
        """Validate image & quota, store photo, run Gemini Vision, and persist materials."""
        project = self._require_access(project_id, user_id, require_architect=True)
        ext, mime_type = self._validate_image(image_bytes, content_type)
        self._enforce_monthly_quota(project_id)
        resolved_date = audit_date or date.today()
        previous = self._repo.get_latest_completed_audit(project_id, on_or_before=resolved_date)
        prev_bytes, prev_mime = self._load_previous_photo(previous)
        audit_id = uuid4()
        path = f"{project_id}/{audit_id}.{ext}"
        try:
            self._repo.upload_photo(path, image_bytes, mime_type)
            ctx = f"{project.name} ({project.total_m2} m2, inicio {project.start_date})"
            prev_cats = previous.calculated_materials_json.category_progress if previous else None
            vision = self._vision.analyze_construction_progress(
                image_bytes, mime_type, prev_bytes, ctx, prev_mime,
                previous_category_progress=prev_cats,
            )
            created, effective_cats = self._save_calculated_audit(
                audit_id, project_id, user_id, path, resolved_date, previous, vision
            )
            sync_milestones_from_audit(
                project, self._repo.list_milestones(project.id),
                effective_cats, resolved_date, self._repo.update_milestone_status,
            )
            return created
        except (VisionAnalysisError, AuditStorageError) as exc:
            self._repo.delete_photo(path)
            logger.error("Audit creation failed for %s: %s", path, exc)
            _abort(status.HTTP_502_BAD_GATEWAY, str(exc))

    def _save_calculated_audit(
        self, audit_id: UUID, project_id: UUID, user_id: str, path: str,
        resolved_date: date, previous: s.AuditResponse | None, vision: VisionAnalysisResult,
    ) -> tuple[s.AuditResponse, dict[str, float]]:
        prev_cats = previous.calculated_materials_json.category_progress if previous else None
        effective = apply_monotonic_progress(prev_cats or {}, vision.category_progress)
        prev_pct = previous.progress_percentage if previous else None
        prev_global = prev_pct if prev_pct is not None else 0.0
        global_pct = max(prev_global, calculate_obra_gris_progress(effective))
        materials = calculate_justified_materials(
            self._repo.list_project_preset_recipes(project_id),
            prev_global, global_pct,
            previous_category_progress=prev_cats, new_category_progress=effective,
        )
        created = self._repo.create_audit(s.AuditCreateRecord(
            id=audit_id, project_id=project_id, user_id=UUID(user_id), image_url=path,
            previous_audit_id=previous.id if previous else None,
            progress_percentage=global_pct, audit_date=resolved_date,
            ai_observations=vision.format_summary(), calculated_materials_json=materials,
        ))
        return created, effective

    def delete_audit(self, project_id: UUID, audit_id: UUID, user_id: str) -> None:
        """Delete a site audit and its stored photo (architect role required)."""
        self._require_access(project_id, user_id, require_architect=True)
        audit = self._repo.get_audit(project_id, audit_id)
        if audit is None:
            _abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
        try:
            if not self._repo.delete_audit(project_id, audit_id):
                _abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
        except AuditStorageError as exc:
            _abort(status.HTTP_502_BAD_GATEWAY, str(exc))
        if audit.image_url:
            self._repo.delete_photo(audit.image_url)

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
        found = self._repo.get_project_with_role(project_id, user_id)
        if found is None:
            _abort(status.HTTP_404_NOT_FOUND, "Project not found.")
        project, role = found
        if role is None:
            _abort(status.HTTP_403_FORBIDDEN, "Project access denied.")
        if require_architect and role != "architect":
            _abort(status.HTTP_403_FORBIDDEN, "Architect role required.")
        return project

    def _validate_image(self, image_bytes: bytes, content_type: str | None) -> tuple[str, str]:
        mime = (content_type or "").split(";")[0].strip().lower()
        ext = ALLOWED_MIME.get(mime)
        if ext is None:
            _abort(status.HTTP_400_BAD_REQUEST, "Tipo MIME no soportado. Usá JPEG, PNG o WebP.")
        if not image_bytes:
            _abort(status.HTTP_400_BAD_REQUEST, "El archivo de imagen está vacío.")
        if len(image_bytes) > self._max_upload_bytes:
            _abort(
                status.HTTP_413_CONTENT_TOO_LARGE, "La imagen supera el máximo permitido de 5 MB."
            )
        return ext, mime

    def _enforce_monthly_quota(self, project_id: UUID) -> None:
        month_start = datetime.now(tz=UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if self._repo.count_monthly_audits(project_id, month_start) >= self._max_monthly_audits:
            _abort(status.HTTP_429_TOO_MANY_REQUESTS, "Se alcanzó el límite mensual de auditorías.")

    def _load_previous_photo(self, previous: s.AuditResponse | None) -> tuple[bytes | None, str]:
        if previous is None or not previous.image_url:
            return None, "image/jpeg"
        ext = previous.image_url.rsplit(".", maxsplit=1)[-1].lower()
        return self._repo.download_photo(previous.image_url), EXT_TO_MIME.get(ext, "image/jpeg")
