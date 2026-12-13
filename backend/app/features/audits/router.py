"""HTTP router for project site audits, photo uploads, and PDF report exports."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status

from app.core.config import get_settings
from app.core.database import get_supabase_client
from app.core.rate_limit import (
    AI_RATE_LIMIT,
    AI_RATE_LIMIT_MESSAGE,
    get_authenticated_user_key,
    limiter,
)
from app.core.security import AuthenticatedUser, get_current_user
from app.features.audits.repository import SupabaseAuditsRepository
from app.features.audits.schemas import AuditPreviewResponse, AuditResponse, AuditUpdateRequest
from app.features.audits.service import AuditsService
from app.integrations.gemini_vision import GeminiVisionClient

router = APIRouter(prefix="/projects/{project_id}/audits", tags=["audits"])


async def _read_bounded_upload(file: UploadFile) -> bytes:
    """Read at most max_upload_size_mb + 1 bytes to prevent memory exhaustion on huge uploads."""
    max_bytes = get_settings().max_upload_size_mb * 1024 * 1024
    return await file.read(max_bytes + 1)


def get_audits_service(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> AuditsService:
    """Provide audits service bound to the authenticated user's DB client and AI settings."""
    settings = get_settings()
    client = get_supabase_client(access_token=current_user.access_token)
    repo = SupabaseAuditsRepository(client, bucket_name=settings.audit_photos_bucket)
    vision = GeminiVisionClient(
        api_key=settings.gemini_api_key,
        model=settings.gemini_model,
        max_output_tokens=settings.gemini_max_output_tokens,
    )
    return AuditsService(
        repository=repo,
        vision_client=vision,
        max_upload_size_mb=settings.max_upload_size_mb,
        max_monthly_audits=settings.max_monthly_audits_per_project,
    )


@router.post("/analyze-preview", response_model=AuditPreviewResponse)
@limiter.limit(
    AI_RATE_LIMIT,
    key_func=get_authenticated_user_key,
    error_message=AI_RATE_LIMIT_MESSAGE,
)
async def analyze_audit_preview(
    request: Request,
    project_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
    file: Annotated[UploadFile, File()],
    audit_date: Annotated[date | None, Form()] = None,
) -> AuditPreviewResponse:
    """Analyze a site photo with Gemini Vision and return an editable draft without saving."""
    _ = request
    image_bytes = await _read_bounded_upload(file)
    return service.analyze_audit_preview(
        project_id=project_id,
        user_id=current_user.user_id,
        image_bytes=image_bytes,
        content_type=file.content_type,
        audit_date=audit_date,
    )


@router.post("", response_model=AuditResponse, status_code=status.HTTP_201_CREATED)
async def create_audit(
    project_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
    file: Annotated[UploadFile | None, File()] = None,
    audit_date: Annotated[date | None, Form()] = None,
    ai_summary: Annotated[str | None, Form()] = None,
    category_progress: Annotated[str | None, Form()] = None,
    milestone_progress_updates: Annotated[str | None, Form()] = None,
) -> AuditResponse:
    """Create a site audit from an optional photo (AI) or a manual site log entry."""
    image_bytes = await _read_bounded_upload(file) if file is not None else None
    content_type = file.content_type if file is not None else None
    return service.create_audit(
        project_id=project_id,
        user_id=current_user.user_id,
        image_bytes=image_bytes,
        content_type=content_type,
        audit_date=audit_date,
        ai_summary=ai_summary,
        category_progress_json=category_progress,
        milestone_progress_json=milestone_progress_updates,
    )


@router.get("", response_model=list[AuditResponse])
async def list_audits(
    project_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
) -> list[AuditResponse]:
    """List chronological site audits for a project."""
    return service.list_audits(project_id=project_id, user_id=current_user.user_id)


@router.patch("/{audit_id}", response_model=AuditResponse)
async def update_audit(
    project_id: UUID,
    audit_id: UUID,
    payload: AuditUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
) -> AuditResponse:
    """Apply architect corrections to an audit and recalculate progress and materials."""
    return service.update_audit(
        project_id=project_id,
        audit_id=audit_id,
        user_id=current_user.user_id,
        payload=payload,
    )


@router.get("/{audit_id}/report.pdf")
@router.get("/{audit_id}/pdf")
async def download_audit_report_pdf(
    project_id: UUID,
    audit_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
    include_materials: Annotated[bool, Query()] = True,
) -> Response:
    """Generate and return the Spanish PDF progress & optional materials report for an audit."""
    pdf_bytes = service.generate_report_pdf(
        project_id=project_id,
        audit_id=audit_id,
        user_id=current_user.user_id,
        include_materials=include_materials,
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
