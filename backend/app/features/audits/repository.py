"""Persistence protocol and Supabase repository for site audits and storage."""

import logging
from datetime import datetime
from typing import Protocol
from uuid import UUID

import httpx

from app.features.audits.schemas import (
    AuditCreateRecord,
    AuditResponse,
    ProjectPresetRecipe,
)
from app.features.presets.schemas import PresetBase
from app.features.projects.schemas import MilestoneRecord, ProjectResponse, ProjectRole

logger = logging.getLogger(__name__)


class AuditsRepository(Protocol):
    """Persistence and storage contract for site audits."""

    def get_project(self, project_id: UUID) -> ProjectResponse | None: ...
    def get_member_role(self, project_id: UUID, user_id: str) -> ProjectRole | None: ...
    def list_milestones(self, project_id: UUID) -> list[MilestoneRecord]: ...
    def list_project_preset_recipes(self, project_id: UUID) -> list[ProjectPresetRecipe]: ...
    def count_monthly_audits(self, project_id: UUID, month_start: datetime) -> int: ...
    def list_audits(self, project_id: UUID) -> list[AuditResponse]: ...
    def get_latest_completed_audit(self, project_id: UUID) -> AuditResponse | None: ...
    def get_audit(self, project_id: UUID, audit_id: UUID) -> AuditResponse | None: ...
    def upload_photo(self, path: str, data: bytes, mime_type: str) -> None: ...
    def download_photo(self, path: str) -> bytes | None: ...
    def delete_photo(self, path: str) -> None: ...
    def create_audit(self, record: AuditCreateRecord) -> AuditResponse: ...


def _parse_preset_recipe(row: dict[str, object]) -> ProjectPresetRecipe | None:
    """Convert joined project_presets + presets PostgREST row into ProjectPresetRecipe."""
    nested = row.get("presets")
    if not isinstance(nested, dict):
        return None
    return ProjectPresetRecipe.model_validate({
        "id": row["id"],
        "project_id": row["project_id"],
        "preset_id": row["preset_id"],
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

    def get_project(self, project_id: UUID) -> ProjectResponse | None:
        res = self._tbl("projects").select("*").eq("id", str(project_id)).limit(1).execute()  # type: ignore[attr-defined]
        return ProjectResponse.model_validate(res.data[0]) if res.data else None

    def get_member_role(self, project_id: UUID, user_id: str) -> ProjectRole | None:
        res = (
            self._tbl("project_members")  # type: ignore[attr-defined]
            .select("role")
            .eq("project_id", str(project_id))
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )
        return res.data[0]["role"] if res.data else None  # type: ignore[return-value]

    def list_milestones(self, project_id: UUID) -> list[MilestoneRecord]:
        q = self._tbl("milestones").select("*").eq("project_id", str(project_id))  # type: ignore[attr-defined]
        res = q.order("target_day").execute()
        return [MilestoneRecord.model_validate(row) for row in res.data]

    def list_project_preset_recipes(self, project_id: UUID) -> list[ProjectPresetRecipe]:
        res = (
            self._tbl("project_presets")  # type: ignore[attr-defined]
            .select("*, presets(name, category, unit, base_consumption_json, waste_percentage)")
            .eq("project_id", str(project_id))
            .execute()
        )
        recipes = [_parse_preset_recipe(row) for row in res.data]
        return [item for item in recipes if item is not None]

    def count_monthly_audits(self, project_id: UUID, month_start: datetime) -> int:
        res = (
            self._tbl("audits")  # type: ignore[attr-defined]
            .select("id", count="exact")
            .eq("project_id", str(project_id))
            .gte("created_at", month_start.isoformat())
            .execute()
        )
        return int(res.count) if res.count is not None else len(res.data)

    def list_audits(self, project_id: UUID) -> list[AuditResponse]:
        q = self._tbl("audits").select("*").eq("project_id", str(project_id))  # type: ignore[attr-defined]
        res = q.order("created_at").execute()
        return [AuditResponse.model_validate(row) for row in res.data]

    def get_latest_completed_audit(self, project_id: UUID) -> AuditResponse | None:
        res = (
            self._tbl("audits")  # type: ignore[attr-defined]
            .select("*")
            .eq("project_id", str(project_id))
            .eq("status", "completed")
            .order("created_at", desc=True)
            .limit(1)
            .execute()
        )
        return AuditResponse.model_validate(res.data[0]) if res.data else None

    def get_audit(self, project_id: UUID, audit_id: UUID) -> AuditResponse | None:
        res = (
            self._tbl("audits")  # type: ignore[attr-defined]
            .select("*")
            .eq("project_id", str(project_id))
            .eq("id", str(audit_id))
            .limit(1)
            .execute()
        )
        return AuditResponse.model_validate(res.data[0]) if res.data else None

    def upload_photo(self, path: str, data: bytes, mime_type: str) -> None:
        bucket = self._db.storage.from_(self._bucket)  # type: ignore[attr-defined]
        bucket.upload(path, data, {"content-type": mime_type})

    def download_photo(self, path: str) -> bytes | None:
        try:
            bucket = self._db.storage.from_(self._bucket)  # type: ignore[attr-defined]
            data: bytes = bucket.download(path)
            return data
        except (httpx.HTTPError, OSError, RuntimeError, ValueError) as exc:
            logger.warning("Could not download previous audit photo %s: %s", path, exc)
            return None

    def delete_photo(self, path: str) -> None:
        try:
            bucket = self._db.storage.from_(self._bucket)  # type: ignore[attr-defined]
            bucket.remove([path])
        except (httpx.HTTPError, OSError, RuntimeError, ValueError) as exc:
            logger.warning("Could not clean up audit photo %s: %s", path, exc)

    def create_audit(self, record: AuditCreateRecord) -> AuditResponse:
        res = self._tbl("audits").insert(record.model_dump(mode="json")).execute()  # type: ignore[attr-defined]
        return AuditResponse.model_validate(res.data[0])
