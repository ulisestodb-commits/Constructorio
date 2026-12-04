"""HTTP router for project site audits, photo uploads, and PDF report exports."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, status

from app.core.config import get_settings
from app.core.database import get_supabase_client
from app.core.security import AuthenticatedUser, get_current_user
from app.features.audits.repository import SupabaseAuditsRepository
from app.features.audits.schemas import AuditResponse
from app.features.audits.service import AuditsService
from app.integrations.gemini_vision import GeminiVisionClient

router = APIRouter(prefix="/projects/{project_id}/audits", tags=["audits"])


def get_audits_service(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> AuditsService:
    """Provide audits service bound to the authenticated user's DB client and AI settings."""
    settings = get_settings()
    client = get_supabase_client(access_token=current_user.access_token)
    repo = SupabaseAuditsRepository(client, bucket_name=settings.audit_photos_bucket)
    vision = GeminiVisionClient(api_key=settings.gemini_api_key, model=settings.gemini_model)
    return AuditsService(
        repository=repo,
        vision_client=vision,
        max_upload_size_mb=settings.max_upload_size_mb,
        max_monthly_audits=settings.max_monthly_audits_per_project,
    )


@router.post("", response_model=AuditResponse, status_code=status.HTTP_201_CREATED)
async def create_audit(
    project_id: UUID,
    file: Annotated[UploadFile, File(...)],
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
    audit_date: Annotated[date | None, Form()] = None,
) -> AuditResponse:
    """Upload a site photograph, analyze progress via Gemini Vision, and persist materials."""
    image_bytes = await file.read()
    return service.create_audit(
        project_id=project_id,
        user_id=current_user.user_id,
        image_bytes=image_bytes,
        content_type=file.content_type,
        audit_date=audit_date,
    )


@router.get("", response_model=list[AuditResponse])
async def list_audits(
    project_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
) -> list[AuditResponse]:
    """List chronological site audits for a project."""
    return service.list_audits(project_id=project_id, user_id=current_user.user_id)


@router.get("/{audit_id}/report.pdf")
async def download_audit_report_pdf(
    project_id: UUID,
    audit_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
) -> Response:
    """Generate and return the Spanish PDF progress & materials report for an audit."""
    pdf_bytes = service.generate_report_pdf(
        project_id=project_id,
        audit_id=audit_id,
        user_id=current_user.user_id,
    )
    headers = {"Content-Disposition": f'inline; filename="audit-{audit_id}.pdf"'}
    return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)


@router.delete("/{audit_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_audit(
    project_id: UUID,
    audit_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
) -> Response:
    """Delete an audit record and its stored photograph (architect role required)."""
    service.delete_audit(project_id=project_id, audit_id=audit_id, user_id=current_user.user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
