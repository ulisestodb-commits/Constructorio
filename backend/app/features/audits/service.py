"""Business logic service for site photo audits, material justification, and PDF exports."""

import logging
from datetime import UTC, date, datetime
from typing import NoReturn
from uuid import UUID, uuid4

from fastapi import HTTPException, status

from app.features.audits import materials_calculator as mc
from app.features.audits import schemas as s
from app.features.audits.milestone_sync import sync_milestones_from_audit
from app.features.audits.repository import AuditsRepository, AuditStorageError
from app.features.projects.schedule_calculator import calculate_project_schedule
from app.features.projects.schemas import ProjectResponse, ProjectScheduleSummaryResponse
from app.integrations.gemini_vision import VisionAnalysisError, VisionAnalyzer
from app.integrations.pdf_generator import generate_audit_report_pdf

logger = logging.getLogger(__name__)
OBRA_GRIS_WEIGHTS = mc.OBRA_GRIS_WEIGHTS
calculate_justified_materials = mc.calculate_justified_materials
calculate_obra_gris_progress = mc.calculate_obra_gris_progress
def _abort(code: int, detail: str) -> NoReturn:
    raise HTTPException(status_code=code, detail=detail)
class AuditsService:
    """Coordinates image validation, quota limits, vision analysis, materials, and PDFs."""
    def __init__(
        self, repository: AuditsRepository, vision_client: VisionAnalyzer,
        max_upload_size_mb: int = 5, max_monthly_audits: int = 20,
    ) -> None:
        self._repo, self._vision = repository, vision_client
        self._max_upload_bytes = max_upload_size_mb * 1024 * 1024
        self._max_monthly_audits = max_monthly_audits

    def list_audits(self, project_id: UUID, user_id: str) -> list[s.AuditResponse]:
        """List chronological site audits for a project member."""
        self._require_access(project_id, user_id)
        return self._repo.list_audits(project_id)

    def _create_photo_audit(
        self, project: ProjectResponse, user_id: str, image_bytes: bytes,
        content_type: str | None, resolved_date: date, previous: s.AuditResponse | None,
        manual_updates: dict[UUID, float] | None,
    ) -> s.AuditResponse:
        ext, mime_type = self._validate_image(image_bytes, content_type)
        self._enforce_monthly_quota(project.id)
        prev_bytes, prev_mime = self._load_previous_photo(previous)
        audit_id = uuid4()
        path = f"{project.id}/{audit_id}.{ext}"
        try:
            self._repo.upload_photo(path, image_bytes, mime_type)
            ctx = f"{project.name} ({project.total_m2} m2, inicio {project.start_date})"
            prev_cats = previous.calculated_materials_json.category_progress if previous else None
            vision = self._vision.analyze_construction_progress(
                image_bytes, mime_type, prev_bytes, ctx, prev_mime, prev_cats,
            )
            effective = mc.apply_monotonic_progress(prev_cats or {}, vision.category_progress)
            return self._persist_and_sync(
                audit_id, project, user_id, path, resolved_date,
                previous, effective, vision.format_summary(), manual_updates,
            )
        except (VisionAnalysisError, AuditStorageError) as exc:
            self._repo.delete_photo(path)
            logger.error("Audit creation failed for %s: %s", path, exc)
            _abort(status.HTTP_502_BAD_GATEWAY, str(exc))
    def create_audit(
        self, project_id: UUID, user_id: str, image_bytes: bytes | None = None,
        content_type: str | None = None, audit_date: date | None = None,
        ai_summary: str | None = None, category_progress_json: str | None = None,
        milestone_progress_json: str | None = None,
    ) -> s.AuditResponse:
        """Create a visual AI audit (with photo) or a manual site log entry (without photo)."""
        project = self._require_access(project_id, user_id, require_architect=True)
        resolved_date = audit_date or date.today()
        previous = self._repo.get_latest_completed_audit(project_id, on_or_before=resolved_date)
        try:
            manual_updates = s.parse_milestone_progress_updates(milestone_progress_json)
            if image_bytes is not None:
                return self._create_photo_audit(
                    project, user_id, image_bytes, content_type,
                    resolved_date, previous, manual_updates,
                )
            prev_cats = previous.calculated_materials_json.category_progress if previous else None
            summary, effective = s.parse_manual_audit_inputs(
                ai_summary, category_progress_json, prev_cats
            )
        except ValueError as exc:
            _abort(status.HTTP_400_BAD_REQUEST, str(exc))
        try:
            return self._persist_and_sync(
                uuid4(), project, user_id, None, resolved_date,
                previous, effective, summary, manual_updates,
            )
        except AuditStorageError as exc:
            _abort(status.HTTP_502_BAD_GATEWAY, str(exc))
    def _persist_and_sync(
        self, audit_id: UUID, project: ProjectResponse, user_id: str, path: str | None,
        resolved_date: date, previous: s.AuditResponse | None, effective: dict[str, float],
        observations: str, manual_updates: dict[UUID, float] | None = None,
    ) -> s.AuditResponse:
        prev_cats = previous.calculated_materials_json.category_progress if previous else None
        prev_g = previous.progress_percentage if previous and previous.progress_percentage else 0.0
        global_pct = max(prev_g, calculate_obra_gris_progress(effective))
        materials = calculate_justified_materials(
            self._repo.list_project_preset_recipes(project.id), prev_g, global_pct,
            previous_category_progress=prev_cats, new_category_progress=effective,
        )
        rec = s.AuditCreateRecord(
            id=audit_id, project_id=project.id, user_id=UUID(user_id), image_url=path,
            previous_audit_id=previous.id if previous else None, progress_percentage=global_pct,
            audit_date=resolved_date, ai_observations=observations,
            calculated_materials_json=materials,
        )
        created = self._repo.create_audit(rec)
        sync_milestones_from_audit(
            project, self._repo.list_milestones(project.id), effective, resolved_date,
            self._repo.update_milestone_status, manual_updates=manual_updates,
        )
        return created
    def update_audit(
        self, project_id: UUID, audit_id: UUID, user_id: str, payload: s.AuditUpdateRequest
    ) -> s.AuditResponse:
        """Apply architect corrections, recalculate deltas, and resync milestones."""
        project = self._require_access(project_id, user_id, require_architect=True)
        audit = self._require_audit(project_id, audit_id)
        dt = payload.audit_date or audit.audit_date or audit.created_at.date()
        prev = mc.find_previous_completed_audit(self._repo.list_audits(project_id), audit, dt)
        record, _ = mc.build_audit_update_record(
            audit, payload, prev, self._repo.list_project_preset_recipes(project_id)
        )
        try:
            updated = self._repo.update_audit(project_id, audit_id, record)
        except AuditStorageError as exc:
            _abort(status.HTTP_502_BAD_GATEWAY, str(exc))
        if updated is None:
            _abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
        latest = self._repo.get_latest_completed_audit(project.id) or updated
        sync_milestones_from_audit(
            project, self._repo.list_milestones(project.id),
            latest.calculated_materials_json.category_progress,
            latest.audit_date or latest.created_at.date(), self._repo.update_milestone_status,
            allow_downgrade=True, manual_updates=payload.milestone_progress_updates,
        )
        return updated
    def delete_audit(self, project_id: UUID, audit_id: UUID, user_id: str) -> None:
        """Delete a site audit and its stored photo (architect role required)."""
        self._require_access(project_id, user_id, require_architect=True)
        audit = self._require_audit(project_id, audit_id)
        try:
            if not self._repo.delete_audit(project_id, audit_id):
                _abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
        except AuditStorageError as exc:
            _abort(status.HTTP_502_BAD_GATEWAY, str(exc))
        if audit.image_url:
            self._repo.delete_photo(audit.image_url)
    def generate_report_pdf(
        self, project_id: UUID, audit_id: UUID, user_id: str, include_materials: bool = True
    ) -> bytes:
        """Build a Spanish PDF progress and optional justified materials report for an audit."""
        project = self._require_access(project_id, user_id)
        audit = self._require_audit(project_id, audit_id)
        summary = calculate_project_schedule(
            project.start_date, project.target_days, self._repo.list_milestones(project_id)
        )
        return generate_audit_report_pdf(
            project, audit, ProjectScheduleSummaryResponse.from_summary(summary), include_materials
        )
    def _require_audit(self, project_id: UUID, audit_id: UUID) -> s.AuditResponse:
        if (audit := self._repo.get_audit(project_id, audit_id)) is None:
            _abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
        return audit
    def _require_access(
        self, project_id: UUID, user_id: str, require_architect: bool = False
    ) -> ProjectResponse:
        if (found := self._repo.get_project_with_role(project_id, user_id)) is None:
            _abort(status.HTTP_404_NOT_FOUND, "Project not found.")
        project, role = found
        if role is None or (require_architect and role != "architect"):
            msg = "Architect role required." if role else "Project access denied."
            _abort(status.HTTP_403_FORBIDDEN, msg)
        return project
    def _validate_image(self, image_bytes: bytes, content_type: str | None) -> tuple[str, str]:
        try:
            return s.validate_upload_image(image_bytes, content_type, self._max_upload_bytes)
        except OverflowError as exc:
            _abort(status.HTTP_413_CONTENT_TOO_LARGE, str(exc))
        except ValueError as exc:
            _abort(status.HTTP_400_BAD_REQUEST, str(exc))
    def _enforce_monthly_quota(self, project_id: UUID) -> None:
        start = datetime.now(tz=UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if self._repo.count_monthly_audits(project_id, start) >= self._max_monthly_audits:
            _abort(status.HTTP_429_TOO_MANY_REQUESTS, "Se alcanzó el límite mensual de auditorías.")
    def _load_previous_photo(self, previous: s.AuditResponse | None) -> tuple[bytes | None, str]:
        if previous is None or not previous.image_url:
            return None, "image/jpeg"
        ext = previous.image_url.rsplit(".", maxsplit=1)[-1].lower()
        return self._repo.download_photo(previous.image_url), s.EXT_TO_MIME.get(ext, "image/jpeg")
