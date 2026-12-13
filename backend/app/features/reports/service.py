"""Business logic service assembling real-time project data for Historia Clínica PDFs."""

from collections.abc import Sequence
from datetime import date
from uuid import UUID

from fastapi import HTTPException, status

from app.features.audits.repository import AuditsRepository
from app.features.audits.schemas import AuditResponse
from app.features.projects.repository import ProjectsRepository
from app.features.projects.schedule_calculator import calculate_project_schedule
from app.features.projects.schemas import (
    MilestoneRecord,
    ProjectDetailResponse,
    ProjectResponse,
)
from app.features.reports.schemas import ProjectReportDataResponse, ReportAuditItem
from app.integrations.image_encoder import encode_image_bytes_to_jpeg_data_url


def _phase_average(milestones: Sequence[MilestoneRecord], phase: str) -> float:
    scoped = [m for m in milestones if m.phase == phase]
    if not scoped:
        return 0.0
    total = sum(
        100.0 if m.status == "completed" else max(0.0, min(100.0, float(m.progress_percentage)))
        for m in scoped
    )
    return round(total / len(scoped), 1)


def _sort_audits_newest_first(audits: Sequence[AuditResponse]) -> list[AuditResponse]:
    return sorted(
        audits,
        key=lambda item: (item.audit_date or item.created_at.date(), item.created_at),
        reverse=True,
    )


class ReportsService:
    """Builds CORS-safe, up-to-date report payloads for client-side vector PDF generation."""

    def __init__(
        self,
        projects_repository: ProjectsRepository,
        audits_repository: AuditsRepository,
    ) -> None:
        self._projects = projects_repository
        self._audits = audits_repository

    def get_project_report_data(
        self, project_id: UUID, user_id: str, reference_date: date | None = None
    ) -> ProjectReportDataResponse:
        """Assemble real project progress, milestones, materials, and newest-first audits."""
        project = self._require_member(project_id, user_id)
        milestones = self._projects.list_milestones(project_id)
        presets = self._projects.list_project_presets(project_id)
        schedule = calculate_project_schedule(
            project.start_date, project.target_days, milestones, reference_date
        )
        detail = ProjectDetailResponse.assemble(project, milestones, presets, schedule)
        audits = _sort_audits_newest_first(self._audits.list_audits(project_id))
        return ProjectReportDataResponse(
            project_id=project.id,
            name=project.name,
            project_type=project.project_type,
            total_m2=project.total_m2,
            start_date=project.start_date,
            target_days=project.target_days,
            generated_at=reference_date or date.today(),
            global_progress_percentage=detail.global_progress_percentage,
            obra_gris_pct=_phase_average(milestones, "obra_gris"),
            terminaciones_pct=_phase_average(milestones, "terminaciones"),
            schedule_summary=detail.schedule_summary,
            milestones=detail.milestones,
            projected_materials=detail.projected_materials,
            audits=[self._to_report_audit(project.id, item) for item in audits],
        )

    def _require_member(self, project_id: UUID, user_id: str) -> ProjectResponse:
        found = self._projects.get_project_with_role(project_id, user_id)
        if found is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
        project, role = found
        if role is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Project access denied."
            )
        return project

    def _to_report_audit(self, project_id: UUID, item: AuditResponse) -> ReportAuditItem:
        photo_url = item.image_url if (item.image_url or "").startswith(f"{project_id}/") else None
        raw_bytes = self._audits.download_photo(photo_url) if photo_url else None
        data_url = encode_image_bytes_to_jpeg_data_url(raw_bytes)
        return ReportAuditItem(
            id=item.id,
            audit_date=item.audit_date or item.created_at.date(),
            created_at=item.created_at,
            ai_observations=(item.ai_observations or "Sin observaciones registradas.").strip(),
            has_photo=bool(item.image_url),
            image_data_url=data_url,
        )
