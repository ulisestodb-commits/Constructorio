"""Business logic service for site audits, optional AI preview, materials, and PDFs."""

import logging
from datetime import date
from uuid import UUID, uuid4

from fastapi import status

from app.features.audits import guards as g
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


class AuditsService:
    """Coordinates image validation, optional AI helper previews, persistence, and sync."""

    def __init__(
        self, repository: AuditsRepository, vision_client: VisionAnalyzer,
        max_upload_size_mb: int = 5, max_monthly_audits: int = 20,
    ) -> None:
        self._repo, self._vision = repository, vision_client
        self._max_upload_bytes = max_upload_size_mb * 1024 * 1024
        self._max_monthly_audits = max_monthly_audits

    def list_audits(self, project_id: UUID, user_id: str) -> list[s.AuditResponse]:
        """List chronological site audits for a project member."""
        g.require_project_access(self._repo, project_id, user_id)
        return self._repo.list_audits(project_id)

    def analyze_audit_preview(
        self, project_id: UUID, user_id: str, image_bytes: bytes,
        content_type: str | None, audit_date: date | None = None,
    ) -> s.AuditPreviewResponse:
        """Analyze a site photo with Gemini Vision and return a draft without persisting."""
        project = g.require_project_access(self._repo, project_id, user_id, require_architect=True)
        _, mime = g.validate_image_or_abort(image_bytes, content_type, self._max_upload_bytes)
        g.enforce_monthly_quota(self._repo, project.id, self._max_monthly_audits)
        prev = self._repo.get_latest_completed_audit(
            project_id, on_or_before=audit_date or date.today()
        )
        prev_bytes, prev_mime = g.load_previous_photo(self._repo, prev, project.id)
        prev_cats = prev.calculated_materials_json.category_progress if prev else None
        ctx = f"{project.name} ({project.total_m2} m2, inicio {project.start_date})"
        try:
            vision = self._vision.analyze_construction_progress(
                image_bytes, mime, prev_bytes, ctx, prev_mime, prev_cats,
                project_type=project.project_type,
            )
        except VisionAnalysisError as exc:
            logger.error("Audit preview failed for project %s: %s", project_id, exc)
            g.abort(status.HTTP_502_BAD_GATEWAY, str(exc))
        effective = mc.apply_monotonic_progress(prev_cats or {}, vision.category_progress)
        return s.AuditPreviewResponse(
            ai_summary=vision.format_summary(),
            category_progress={k: int(round(v)) for k, v in effective.items()},
        )

    def create_audit(
        self, project_id: UUID, user_id: str, image_bytes: bytes | None = None,
        content_type: str | None = None, audit_date: date | None = None,
        ai_summary: str | None = None, category_progress_json: str | None = None,
        milestone_progress_json: str | None = None,
    ) -> s.AuditResponse:
        """Persist a site audit (with or without photo) directly without invoking AI."""
        project = g.require_project_access(self._repo, project_id, user_id, require_architect=True)
        resolved_date = audit_date or date.today()
        prev = self._repo.get_latest_completed_audit(project_id, on_or_before=resolved_date)
        prev_cats = prev.calculated_materials_json.category_progress if prev else None
        try:
            manual_updates = s.parse_milestone_progress_updates(milestone_progress_json)
            summary, effective = s.parse_manual_audit_inputs(
                ai_summary, category_progress_json, prev_cats, has_photo=image_bytes is not None
            )
        except ValueError as exc:
            g.abort(status.HTTP_400_BAD_REQUEST, str(exc))
        audit_id = uuid4()
        path = self._upload_optional_photo(project.id, audit_id, image_bytes, content_type)
        try:
            return self._persist_and_sync(
                audit_id, project, user_id, path, resolved_date,
                prev, effective, summary, manual_updates,
            )
        except AuditStorageError as exc:
            if path:
                self._repo.delete_photo(path)
            logger.error("Audit persistence failed for %s: %s", project_id, exc)
            g.abort(status.HTTP_502_BAD_GATEWAY, str(exc))

    def _upload_optional_photo(
        self, project_id: UUID, audit_id: UUID, image_bytes: bytes | None, content_type: str | None
    ) -> str | None:
        if image_bytes is None:
            return None
        ext, mime = g.validate_image_or_abort(image_bytes, content_type, self._max_upload_bytes)
        g.enforce_monthly_quota(self._repo, project_id, self._max_monthly_audits)
        path = f"{project_id}/{audit_id}.{ext}"
        try:
            self._repo.upload_photo(path, image_bytes, mime)
        except AuditStorageError as exc:
            g.abort(status.HTTP_502_BAD_GATEWAY, str(exc))
        return path

    def _persist_and_sync(
        self, audit_id: UUID, project: ProjectResponse, user_id: str, path: str | None,
        resolved_date: date, prev: s.AuditResponse | None, effective: dict[str, float],
        observations: str, manual_updates: dict[UUID, float] | None = None,
    ) -> s.AuditResponse:
        prev_cats = prev.calculated_materials_json.category_progress if prev else None
        prev_g = prev.progress_percentage if prev and prev.progress_percentage else 0.0
        global_pct = calculate_obra_gris_progress(effective)
        materials = calculate_justified_materials(
            self._repo.list_project_preset_recipes(project.id), prev_g, global_pct,
            previous_category_progress=prev_cats, new_category_progress=effective,
        )
        created = self._repo.create_audit(s.AuditCreateRecord(
            id=audit_id, project_id=project.id, user_id=UUID(user_id), image_url=path,
            previous_audit_id=prev.id if prev else None, progress_percentage=global_pct,
            audit_date=resolved_date, ai_observations=observations,
            calculated_materials_json=materials,
        ))
        sync_milestones_from_audit(
            project, self._repo.list_milestones(project.id), effective, resolved_date,
            self._repo.update_milestone_status, manual_updates=manual_updates,
        )
        return created

    def update_audit(
        self, project_id: UUID, audit_id: UUID, user_id: str, payload: s.AuditUpdateRequest
    ) -> s.AuditResponse:
        """Apply architect corrections, recalculate deltas, and resync milestones."""
        project = g.require_project_access(self._repo, project_id, user_id, require_architect=True)
        audit = g.require_audit_record(self._repo, project_id, audit_id)
        dt = payload.audit_date or audit.audit_date or audit.created_at.date()
        prev = mc.find_previous_completed_audit(self._repo.list_audits(project_id), audit, dt)
        rec, _ = mc.build_audit_update_record(
            audit, payload, prev, self._repo.list_project_preset_recipes(project_id)
        )
        try:
            updated = self._repo.update_audit(project_id, audit_id, rec)
        except AuditStorageError as exc:
            g.abort(status.HTTP_502_BAD_GATEWAY, str(exc))
        if updated is None:
            g.abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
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
        g.require_project_access(self._repo, project_id, user_id, require_architect=True)
        audit = g.require_audit_record(self._repo, project_id, audit_id)
        try:
            if not self._repo.delete_audit(project_id, audit_id):
                g.abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
        except AuditStorageError as exc:
            g.abort(status.HTTP_502_BAD_GATEWAY, str(exc))
        if audit.image_url and audit.image_url.startswith(f"{project_id}/"):
            self._repo.delete_photo(audit.image_url)

    def generate_report_pdf(
        self, project_id: UUID, audit_id: UUID, user_id: str, include_materials: bool = True
    ) -> bytes:
        """Build a Spanish PDF progress and optional justified materials report for an audit."""
        project = g.require_project_access(self._repo, project_id, user_id)
        audit = g.require_audit_record(self._repo, project_id, audit_id)
        summary = calculate_project_schedule(
            project.start_date, project.target_days, self._repo.list_milestones(project_id)
        )
        return generate_audit_report_pdf(
            project, audit, ProjectScheduleSummaryResponse.from_summary(summary), include_materials
        )
