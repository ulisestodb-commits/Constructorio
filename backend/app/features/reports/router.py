"""HTTP router exposing consolidated project data for client-side PDF generation."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.config import get_settings
from app.core.database import get_supabase_client
from app.core.security import AuthenticatedUser, get_current_user
from app.features.audits.repository import SupabaseAuditsRepository
from app.features.projects.repository import SupabaseProjectsRepository
from app.features.reports.schemas import ProjectReportDataResponse
from app.features.reports.service import ReportsService

router = APIRouter(prefix="/projects/{project_id}/report-data", tags=["reports"])


def get_reports_service(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> ReportsService:
    """Provide reports service bound to the authenticated user's Supabase client."""
    settings = get_settings()
    client = get_supabase_client(access_token=current_user.access_token)
    return ReportsService(
        projects_repository=SupabaseProjectsRepository(client),
        audits_repository=SupabaseAuditsRepository(
            client, bucket_name=settings.audit_photos_bucket
        ),
    )


@router.get("", response_model=ProjectReportDataResponse)
async def get_project_report_data(
    project_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ReportsService, Depends(get_reports_service)],
    reference_date: Annotated[date | None, Query()] = None,
) -> ProjectReportDataResponse:
    """Return real-time project metrics, milestones, materials, and newest-first audits."""
    return service.get_project_report_data(
        project_id=project_id,
        user_id=current_user.user_id,
        reference_date=reference_date,
    )
