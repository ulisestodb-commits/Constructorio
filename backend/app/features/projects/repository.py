"""Persistence protocol and Supabase repository for the projects feature."""

from datetime import datetime
from typing import Protocol
from uuid import UUID

from app.core.database import SUPABASE_ERRORS
from app.features.presets.schemas import PresetBase, PresetResponse
from app.features.projects import schemas as s
from app.features.projects.materials_projection import build_preset_calculation


class DuplicateProjectPresetError(RuntimeError):
    """Raised when assigning a preset that is already linked to the project."""

class ProjectsRepository(Protocol):
    """Persistence contract for projects, memberships, milestones, and project presets."""
    def list_projects_for_user(self, user_id: str) -> list[s.ProjectResponse]: ...
    def get_project_with_role(
        self, project_id: UUID, user_id: str
    ) -> tuple[s.ProjectResponse, s.ProjectRole | None] | None: ...
    def create_project(
        self, user_id: str, payload: s.ProjectCreateRequest
    ) -> s.ProjectResponse: ...
    def update_project(
        self, project_id: UUID, user_id: str, payload: s.ProjectUpdateRequest
    ) -> s.ProjectResponse | None: ...
    def list_milestones(self, project_id: UUID) -> list[s.MilestoneRecord]: ...
    def create_milestone(
        self, project_id: UUID, user_id: str, payload: s.MilestoneCreateRequest
    ) -> s.MilestoneRecord: ...
    def update_milestone(
        self, project_id: UUID, milestone_id: UUID, payload: s.MilestoneUpdateRequest,
        completed_at: datetime | None, update_completed_at: bool,
    ) -> s.MilestoneRecord: ...
    def delete_milestone(self, project_id: UUID, milestone_id: UUID) -> bool: ...
    def get_preset(self, preset_id: UUID) -> PresetResponse | None: ...
    def list_project_presets(self, project_id: UUID) -> list[s.ProjectPresetResponse]: ...
    def create_project_preset(
        self, project_id: UUID, payload: s.ProjectPresetCreateRequest, preset: PresetResponse
    ) -> s.ProjectPresetResponse: ...
    def update_project_preset(
        self, project_id: UUID, item_id: UUID, payload: s.ProjectPresetUpdateRequest
    ) -> s.ProjectPresetResponse | None: ...
    def delete_project_preset(self, project_id: UUID, item_id: UUID) -> bool: ...
    def get_latest_audit_progress(self, project_id: UUID) -> float | None: ...


def _to_project_preset(row: dict[str, object]) -> s.ProjectPresetResponse:
    nested = row.get("presets")
    pdata = nested if isinstance(nested, dict) else {}
    custom_waste = row.get("custom_waste_percentage")
    base_waste = pdata.get("waste_percentage")
    calc = None
    if isinstance(pdata.get("base_consumption_json"), dict) and pdata["base_consumption_json"]:
        preset_model = PresetBase.model_validate(pdata)
        qty = float(row["estimated_quantity"])  # type: ignore[arg-type]
        cw = float(custom_waste) if custom_waste is not None else None  # type: ignore[arg-type]
        calc = build_preset_calculation(preset_model, qty, cw)
    return s.ProjectPresetResponse.model_validate({
        **row,
        "effective_waste_percentage": custom_waste if custom_waste is not None else base_waste,
        "preset_name": pdata.get("name"), "preset_category": pdata.get("category"),
        "preset_unit": pdata.get("unit"), "calculated_materials": calc,
    })


class SupabaseProjectsRepository:
    """Supabase PostgREST implementation of ProjectsRepository."""
    def __init__(self, db_client: object) -> None:
        self._db = db_client

    def _tbl(self, name: str) -> object:
        return self._db.table(name)  # type: ignore[attr-defined]

    def _delete_by_project(self, table: str, row_id: UUID, project_id: UUID) -> bool:
        q = self._tbl(table).delete().eq("id", str(row_id))  # type: ignore[attr-defined]
        return bool(q.eq("project_id", str(project_id)).execute().data)

    def list_projects_for_user(self, user_id: str) -> list[s.ProjectResponse]:
        res = (
            self._tbl("projects").select("*, project_members!inner(user_id)")  # type: ignore[attr-defined]
            .eq("project_members.user_id", user_id).order("created_at", desc=True).execute()
        )
        return [s.ProjectResponse.model_validate(row) for row in res.data]

    def get_project_with_role(
        self, project_id: UUID, user_id: str
    ) -> tuple[s.ProjectResponse, s.ProjectRole | None] | None:
        res = (
            self._tbl("projects").select("*, project_members(role)")  # type: ignore[attr-defined]
            .eq("id", str(project_id)).eq("project_members.user_id", user_id).limit(1).execute()
        )
        if not res.data:
            return None
        row = res.data[0]
        members = row.get("project_members") or []
        role: s.ProjectRole | None = members[0]["role"] if members else None
        return s.ProjectResponse.model_validate(row), role

    def create_project(self, user_id: str, payload: s.ProjectCreateRequest) -> s.ProjectResponse:
        base = payload.model_dump(exclude={"auto_populate_milestones"}, mode="json")
        record = {**base, "user_id": user_id, "status": "active"}
        res = self._tbl("projects").insert(record).execute()  # type: ignore[attr-defined]
        return s.ProjectResponse.model_validate(res.data[0])

    def update_project(
        self, project_id: UUID, user_id: str, payload: s.ProjectUpdateRequest
    ) -> s.ProjectResponse | None:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        q = self._tbl("projects").update(updates).eq("id", str(project_id))  # type: ignore[attr-defined]
        res = q.eq("user_id", user_id).execute()
        return s.ProjectResponse.model_validate(res.data[0]) if res.data else None

    def list_milestones(self, project_id: UUID) -> list[s.MilestoneRecord]:
        q = self._tbl("milestones").select("*").eq("project_id", str(project_id))  # type: ignore[attr-defined]
        return [s.MilestoneRecord.model_validate(r) for r in q.order("target_day").execute().data]

    def create_milestone(
        self, project_id: UUID, user_id: str, payload: s.MilestoneCreateRequest
    ) -> s.MilestoneRecord:
        record = {
            **payload.model_dump(mode="json"),
            "project_id": str(project_id), "user_id": user_id, "status": "pending",
        }
        res = self._tbl("milestones").insert(record).execute()  # type: ignore[attr-defined]
        return s.MilestoneRecord.model_validate(res.data[0])

    def update_milestone(
        self, project_id: UUID, milestone_id: UUID, payload: s.MilestoneUpdateRequest,
        completed_at: datetime | None, update_completed_at: bool,
    ) -> s.MilestoneRecord:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        if update_completed_at:
            updates["completed_at"] = completed_at.isoformat() if completed_at else None
        else:
            updates.pop("completed_at", None)
        q = self._tbl("milestones").update(updates).eq("id", str(milestone_id))  # type: ignore[attr-defined]
        res = q.eq("project_id", str(project_id)).execute()
        return s.MilestoneRecord.model_validate(res.data[0])

    def delete_milestone(self, project_id: UUID, milestone_id: UUID) -> bool:
        return self._delete_by_project("milestones", milestone_id, project_id)

    def get_preset(self, preset_id: UUID) -> PresetResponse | None:
        res = self._tbl("presets").select("*").eq("id", str(preset_id)).limit(1).execute()  # type: ignore[attr-defined]
        return PresetResponse.model_validate(res.data[0]) if res.data else None

    def list_project_presets(self, project_id: UUID) -> list[s.ProjectPresetResponse]:
        res = (
            self._tbl("project_presets")  # type: ignore[attr-defined]
            .select("*, presets(name, category, unit, base_consumption_json, waste_percentage)")
            .eq("project_id", str(project_id)).order("created_at").execute()
        )
        return [_to_project_preset(row) for row in res.data]

    def create_project_preset(
        self, project_id: UUID, payload: s.ProjectPresetCreateRequest, preset: PresetResponse
    ) -> s.ProjectPresetResponse:
        record = {**payload.model_dump(mode="json"), "project_id": str(project_id)}
        try:
            res = self._tbl("project_presets").insert(record).execute()  # type: ignore[attr-defined]
        except SUPABASE_ERRORS as exc:
            if "23505" in str(exc):
                raise DuplicateProjectPresetError("Preset already assigned.") from exc
            raise
        fields = {"name", "category", "unit", "base_consumption_json", "waste_percentage"}
        return _to_project_preset({**res.data[0], "presets": preset.model_dump(include=fields)})

    def update_project_preset(
        self, project_id: UUID, item_id: UUID, payload: s.ProjectPresetUpdateRequest
    ) -> s.ProjectPresetResponse | None:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        if updates:
            upd = (
                self._tbl("project_presets")  # type: ignore[attr-defined]
                .update(updates).eq("id", str(item_id)).eq("project_id", str(project_id)).execute()
            )
            if not upd.data:
                return None
        res = (
            self._tbl("project_presets")  # type: ignore[attr-defined]
            .select("*, presets(name, category, unit, base_consumption_json, waste_percentage)")
            .eq("id", str(item_id)).eq("project_id", str(project_id)).limit(1).execute()
        )
        return _to_project_preset(res.data[0]) if res.data else None

    def delete_project_preset(self, project_id: UUID, item_id: UUID) -> bool:
        return self._delete_by_project("project_presets", item_id, project_id)

    def get_latest_audit_progress(self, project_id: UUID) -> float | None:
        res = (
            self._tbl("audits").select("progress_percentage")  # type: ignore[attr-defined]
            .eq("project_id", str(project_id)).eq("status", "completed")
            .order("audit_date", desc=True).order("created_at", desc=True).limit(1).execute()
        )
        if not res.data or res.data[0].get("progress_percentage") is None:
            return None
        return float(res.data[0]["progress_percentage"])
