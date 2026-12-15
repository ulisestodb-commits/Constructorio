"""Persistence protocol and Supabase repository for site audits and storage."""

import logging
from datetime import date, datetime
from typing import Protocol
from uuid import UUID

from app.core.database import SUPABASE_ERRORS
from app.features.audits import schemas as s
from app.features.presets.schemas import PresetBase
from app.features.projects import schemas as ps

logger = logging.getLogger(__name__)


class AuditStorageError(RuntimeError):
    """Raised when uploading or persisting an audit fails in Supabase."""


class AuditsRepository(Protocol):
    """Persistence and storage contract for site audits."""

    def get_project_with_role(
        self, project_id: UUID, user_id: str
    ) -> tuple[ps.ProjectResponse, ps.ProjectRole | None] | None: ...
    def list_milestones(self, project_id: UUID) -> list[ps.MilestoneRecord]: ...
    def list_project_preset_recipes(self, project_id: UUID) -> list[s.ProjectPresetRecipe]: ...
    def count_monthly_audits(self, project_id: UUID, month_start: datetime) -> int: ...
    def list_audits(self, project_id: UUID) -> list[s.AuditResponse]: ...
    def get_latest_completed_audit(
        self, project_id: UUID, on_or_before: date | None = None
    ) -> s.AuditResponse | None: ...
    def get_audit(self, project_id: UUID, audit_id: UUID) -> s.AuditResponse | None: ...
    def upload_photo(self, path: str, data: bytes, mime_type: str) -> None: ...
    def download_photo(self, path: str) -> bytes | None: ...
    def delete_photo(self, path: str) -> None: ...
    def create_audit(self, record: s.AuditCreateRecord) -> s.AuditResponse: ...
    def update_audit(
        self, project_id: UUID, audit_id: UUID, record: s.AuditUpdateRecord
    ) -> s.AuditResponse | None: ...
    def delete_audit(self, project_id: UUID, audit_id: UUID) -> bool: ...
    def update_milestone_status(
        self, project_id: UUID, milestone_id: UUID, status_value: ps.MilestoneStatus,
        completed_at: datetime | None, progress_percentage: float | None = None,
    ) -> ps.MilestoneRecord: ...


def _parse_preset_recipe(row: dict[str, object]) -> s.ProjectPresetRecipe | None:
    """Convert joined project_presets + presets PostgREST row into ProjectPresetRecipe."""
    nested = row.get("presets")
    if not isinstance(nested, dict):
        return None
    return s.ProjectPresetRecipe.model_validate({
        "id": row["id"], "project_id": row["project_id"], "preset_id": row["preset_id"],
        "estimated_quantity": row["estimated_quantity"],
        "custom_waste_percentage": row.get("custom_waste_percentage"),
        "preset": PresetBase.model_validate(nested),
    })


class SupabaseAuditsRepository:
    """Supabase PostgREST + Storage implementation of AuditsRepository."""

    def __init__(self, db_client: object, bucket_name: str = "audit-photos") -> None:
        self._db = db_client
        self._bucket = bucket_name

    def _tbl(self, name: str) -> object:
        return self._db.table(name)  # type: ignore[attr-defined]

    def get_project_with_role(
        self, project_id: UUID, user_id: str
    ) -> tuple[ps.ProjectResponse, ps.ProjectRole | None] | None:
        res = (
            self._tbl("projects").select("*, project_members(role)")  # type: ignore[attr-defined]
            .eq("id", str(project_id)).eq("project_members.user_id", user_id).limit(1).execute()
        )
        if not res.data:
            return None
        row = res.data[0]
        members = row.get("project_members") or []
        role: ps.ProjectRole | None = members[0]["role"] if members else None
        return ps.ProjectResponse.model_validate(row), role

    def list_milestones(self, project_id: UUID) -> list[ps.MilestoneRecord]:
        q = self._tbl("milestones").select("*").eq("project_id", str(project_id))  # type: ignore[attr-defined]
        return [ps.MilestoneRecord.model_validate(r) for r in q.order("target_day").execute().data]

    def list_project_preset_recipes(self, project_id: UUID) -> list[s.ProjectPresetRecipe]:
        res = (
            self._tbl("project_presets")  # type: ignore[attr-defined]
            .select("*, presets(name, category, unit, base_consumption_json, waste_percentage)")
            .eq("project_id", str(project_id)).execute()
        )
        return [item for row in res.data if (item := _parse_preset_recipe(row)) is not None]

    def count_monthly_audits(self, project_id: UUID, month_start: datetime) -> int:
        res = (
            self._tbl("audits").select("id", count="exact")  # type: ignore[attr-defined]
            .eq("project_id", str(project_id)).gte("created_at", month_start.isoformat()).execute()
        )
        return int(res.count) if res.count is not None else len(res.data)

    def list_audits(self, project_id: UUID) -> list[s.AuditResponse]:
        q = self._tbl("audits").select("*").eq("project_id", str(project_id))  # type: ignore[attr-defined]
        res = q.order("audit_date", desc=True).order("created_at", desc=True).execute()
        return [s.AuditResponse.model_validate(row) for row in res.data]

    def get_latest_completed_audit(
        self, project_id: UUID, on_or_before: date | None = None
    ) -> s.AuditResponse | None:
        q = (
            self._tbl("audits").select("*")  # type: ignore[attr-defined]
            .eq("project_id", str(project_id)).eq("status", "completed")
        )
        if on_or_before is not None:
            q = q.lte("audit_date", on_or_before.isoformat())
        res = q.order("audit_date", desc=True).order("created_at", desc=True).limit(1).execute()
        return s.AuditResponse.model_validate(res.data[0]) if res.data else None

    def get_audit(self, project_id: UUID, audit_id: UUID) -> s.AuditResponse | None:
        res = (
            self._tbl("audits").select("*")  # type: ignore[attr-defined]
            .eq("project_id", str(project_id)).eq("id", str(audit_id)).limit(1).execute()
        )
        return s.AuditResponse.model_validate(res.data[0]) if res.data else None

    def upload_photo(self, path: str, data: bytes, mime_type: str) -> None:
        try:
            self._db.storage.from_(self._bucket).upload(path, data, {"content-type": mime_type})  # type: ignore[attr-defined]
        except SUPABASE_ERRORS as exc:
            logger.exception("Storage upload failed for %s: %s", path, exc)
            raise AuditStorageError("No se pudo subir la foto a Storage.") from exc

    def download_photo(self, path: str) -> bytes | None:
        try:
            data: bytes = self._db.storage.from_(self._bucket).download(path)  # type: ignore[attr-defined]
            return data
        except SUPABASE_ERRORS as exc:
            logger.warning("Could not download previous audit photo %s: %s", path, exc)
            return None

    def delete_photo(self, path: str) -> None:
        try:
            self._db.storage.from_(self._bucket).remove([path])  # type: ignore[attr-defined]
        except SUPABASE_ERRORS as exc:
            logger.warning("Could not clean up audit photo %s: %s", path, exc)

    def create_audit(self, record: s.AuditCreateRecord) -> s.AuditResponse:
        try:
            res = self._tbl("audits").insert(record.model_dump(mode="json")).execute()  # type: ignore[attr-defined]
            return s.AuditResponse.model_validate(res.data[0])
        except SUPABASE_ERRORS as exc:
            logger.exception("Failed to insert audit %s: %s", record.id, exc)
            raise AuditStorageError("No se pudo guardar la auditoría en la base de datos.") from exc

    def update_audit(
        self, project_id: UUID, audit_id: UUID, record: s.AuditUpdateRecord
    ) -> s.AuditResponse | None:
        try:
            res = (
                self._tbl("audits").update(record.model_dump(mode="json"))  # type: ignore[attr-defined]
                .eq("project_id", str(project_id)).eq("id", str(audit_id)).execute()
            )
            return s.AuditResponse.model_validate(res.data[0]) if res.data else None
        except SUPABASE_ERRORS as exc:
            logger.exception("Failed to update audit %s: %s", audit_id, exc)
            raise AuditStorageError("No se pudo actualizar la auditoría.") from exc

    def delete_audit(self, project_id: UUID, audit_id: UUID) -> bool:
        try:
            res = (
                self._tbl("audits").delete()  # type: ignore[attr-defined]
                .eq("project_id", str(project_id)).eq("id", str(audit_id)).execute()
            )
            return bool(res.data)
        except SUPABASE_ERRORS as exc:
            logger.exception("Failed to delete audit %s: %s", audit_id, exc)
            raise AuditStorageError("No se pudo eliminar la auditoría.") from exc

    def update_milestone_status(
        self, project_id: UUID, milestone_id: UUID, status_value: ps.MilestoneStatus,
        completed_at: datetime | None, progress_percentage: float | None = None,
    ) -> ps.MilestoneRecord:
        updates: dict[str, object] = {
            "status": status_value,
            "completed_at": completed_at.isoformat() if completed_at else None,
        }
        if progress_percentage is not None:
            updates["progress_percentage"] = round(progress_percentage, 2)
        res = (
            self._tbl("milestones").update(updates)  # type: ignore[attr-defined]
            .eq("id", str(milestone_id)).eq("project_id", str(project_id)).execute()
        )
        return ps.MilestoneRecord.model_validate(res.data[0])
