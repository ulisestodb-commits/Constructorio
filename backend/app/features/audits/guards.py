"""Access, quota, and image validation guard helpers for AuditsService."""

from datetime import UTC, datetime
from typing import NoReturn
from uuid import UUID

from fastapi import HTTPException, status

from app.features.audits import schemas as s
from app.features.audits.repository import AuditsRepository
from app.features.projects.schemas import ProjectResponse


def abort(code: int, detail: str) -> NoReturn:
    """Raise a semantic HTTPException without leaking internal stack traces."""
    raise HTTPException(status_code=code, detail=detail)


def require_project_access(
    repo: AuditsRepository, project_id: UUID, user_id: str, require_architect: bool = False
) -> ProjectResponse:
    """Verify project existence and user role (architect-only when required)."""
    found = repo.get_project_with_role(project_id, user_id)
    if found is None:
        abort(status.HTTP_404_NOT_FOUND, "Project not found.")
    project, role = found
    if role is None or (require_architect and role != "architect"):
        msg = "Architect role required." if role else "Project access denied."
        abort(status.HTTP_403_FORBIDDEN, msg)
    return project


def require_audit_record(
    repo: AuditsRepository, project_id: UUID, audit_id: UUID
) -> s.AuditResponse:
    """Fetch an audit scoped to project_id or raise HTTP 404."""
    audit = repo.get_audit(project_id, audit_id)
    if audit is None:
        abort(status.HTTP_404_NOT_FOUND, "Audit not found.")
    return audit


def validate_image_or_abort(
    image_bytes: bytes, content_type: str | None, max_bytes: int
) -> tuple[str, str]:
    """Validate uploaded photo MIME/size or raise HTTP 400/413."""
    try:
        return s.validate_upload_image(image_bytes, content_type, max_bytes)
    except OverflowError as exc:
        abort(status.HTTP_413_CONTENT_TOO_LARGE, str(exc))
    except ValueError as exc:
        abort(status.HTTP_400_BAD_REQUEST, str(exc))


def enforce_monthly_quota(repo: AuditsRepository, project_id: UUID, max_monthly: int) -> None:
    """Raise HTTP 429 when monthly project photo audit quota is reached."""
    start = datetime.now(tz=UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if repo.count_monthly_audits(project_id, start) >= max_monthly:
        abort(status.HTTP_429_TOO_MANY_REQUESTS, "Se alcanzó el límite mensual de auditorías.")


def load_previous_photo(
    repo: AuditsRepository, prev: s.AuditResponse | None, project_id: UUID | None = None
) -> tuple[bytes | None, str]:
    """Download the previous audit photo bytes scoped to project_id and infer MIME type."""
    if prev is None or not prev.image_url:
        return None, "image/jpeg"
    expected_prefix = f"{project_id or prev.project_id}/"
    if not prev.image_url.startswith(expected_prefix):
        return None, "image/jpeg"
    ext = prev.image_url.rsplit(".", maxsplit=1)[-1].lower()
    return repo.download_photo(prev.image_url), s.EXT_TO_MIME.get(ext, "image/jpeg")
