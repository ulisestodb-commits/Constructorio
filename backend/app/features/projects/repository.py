"""Persistence protocol and Supabase repository for the projects feature."""

from datetime import datetime
from typing import Protocol
from uuid import UUID

from app.features.presets.schemas import PresetResponse
from app.features.projects.schemas import (
    MilestoneCreateRequest,
    MilestoneRecord,
    MilestoneUpdateRequest,
    ProjectCreateRequest,
    ProjectPresetCreateRequest,
    ProjectPresetResponse,
    ProjectPresetUpdateRequest,
    ProjectResponse,
    ProjectRole,
    ProjectUpdateRequest,
)


class ProjectsRepository(Protocol):
    """Persistence contract for projects, memberships, milestones, and project presets."""

    def list_projects_for_user(self, user_id: str) -> list[ProjectResponse]: ...
    def get_project(self, project_id: UUID) -> ProjectResponse | None: ...
    def get_member_role(self, project_id: UUID, user_id: str) -> ProjectRole | None: ...
    def create_project(self, user_id: str, payload: ProjectCreateRequest) -> ProjectResponse: ...
    def update_project(
        self, project_id: UUID, payload: ProjectUpdateRequest
    ) -> ProjectResponse: ...
    def list_milestones(self, project_id: UUID) -> list[MilestoneRecord]: ...
    def create_milestone(
        self, project_id: UUID, user_id: str, payload: MilestoneCreateRequest
    ) -> MilestoneRecord: ...
    def update_milestone(
        self,
        milestone_id: UUID,
        payload: MilestoneUpdateRequest,
        completed_at: datetime | None,
        update_completed_at: bool,
    ) -> MilestoneRecord: ...
    def delete_milestone(self, milestone_id: UUID) -> None: ...
    def get_preset(self, preset_id: UUID) -> PresetResponse | None: ...
    def list_project_presets(self, project_id: UUID) -> list[ProjectPresetResponse]: ...
    def create_project_preset(
        self, project_id: UUID, payload: ProjectPresetCreateRequest, preset: PresetResponse
    ) -> ProjectPresetResponse: ...
    def update_project_preset(
        self, item_id: UUID, payload: ProjectPresetUpdateRequest
    ) -> ProjectPresetResponse: ...
    def delete_project_preset(self, item_id: UUID) -> None: ...


def _to_project_preset(row: dict[str, object]) -> ProjectPresetResponse:
    """Map a PostgREST project_presets row (with optional joined preset) to schema."""
    nested = row.get("presets")
    preset_data = nested if isinstance(nested, dict) else {}
    custom_waste = row.get("custom_waste_percentage")
    base_waste = preset_data.get("waste_percentage")
    return ProjectPresetResponse.model_validate({
        **row,
        "effective_waste_percentage": custom_waste if custom_waste is not None else base_waste,
        "preset_name": preset_data.get("name"),
        "preset_unit": preset_data.get("unit"),
    })


class SupabaseProjectsRepository:
    """Supabase PostgREST implementation of ProjectsRepository."""

    def __init__(self, db_client: object) -> None:
        self._db = db_client

    def _tbl(self, name: str) -> object:
        return self._db.table(name)  # type: ignore[attr-defined]

    def list_projects_for_user(self, user_id: str) -> list[ProjectResponse]:
        members = self._tbl("project_members").select("project_id").eq("user_id", user_id).execute()  # type: ignore[attr-defined]
        ids = [str(row["project_id"]) for row in members.data]
        if not ids:
            return []
        q = self._tbl("projects").select("*").in_("id", ids)  # type: ignore[attr-defined]
        res = q.order("created_at", desc=True).execute()
        return [ProjectResponse.model_validate(row) for row in res.data]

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

    def create_project(self, user_id: str, payload: ProjectCreateRequest) -> ProjectResponse:
        base = payload.model_dump(exclude={"auto_populate_milestones"}, mode="json")
        record = {**base, "user_id": user_id, "status": "active"}
        res = self._tbl("projects").insert(record).execute()  # type: ignore[attr-defined]
        return ProjectResponse.model_validate(res.data[0])

    def update_project(self, project_id: UUID, payload: ProjectUpdateRequest) -> ProjectResponse:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        res = self._tbl("projects").update(updates).eq("id", str(project_id)).execute()  # type: ignore[attr-defined]
        return ProjectResponse.model_validate(res.data[0])

    def list_milestones(self, project_id: UUID) -> list[MilestoneRecord]:
        q = self._tbl("milestones").select("*").eq("project_id", str(project_id))  # type: ignore[attr-defined]
        res = q.order("target_day").execute()
        return [MilestoneRecord.model_validate(row) for row in res.data]

    def create_milestone(
        self, project_id: UUID, user_id: str, payload: MilestoneCreateRequest
    ) -> MilestoneRecord:
        record = {
            **payload.model_dump(mode="json"),
            "project_id": str(project_id),
            "user_id": user_id,
            "status": "pending",
        }
        res = self._tbl("milestones").insert(record).execute()  # type: ignore[attr-defined]
        return MilestoneRecord.model_validate(res.data[0])

    def update_milestone(
        self,
        milestone_id: UUID,
        payload: MilestoneUpdateRequest,
        completed_at: datetime | None,
        update_completed_at: bool,
    ) -> MilestoneRecord:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        if update_completed_at:
            updates["completed_at"] = completed_at.isoformat() if completed_at else None
        res = self._tbl("milestones").update(updates).eq("id", str(milestone_id)).execute()  # type: ignore[attr-defined]
        return MilestoneRecord.model_validate(res.data[0])

    def delete_milestone(self, milestone_id: UUID) -> None:
        self._tbl("milestones").delete().eq("id", str(milestone_id)).execute()  # type: ignore[attr-defined]

    def get_preset(self, preset_id: UUID) -> PresetResponse | None:
        res = self._tbl("presets").select("*").eq("id", str(preset_id)).limit(1).execute()  # type: ignore[attr-defined]
        return PresetResponse.model_validate(res.data[0]) if res.data else None

    def list_project_presets(self, project_id: UUID) -> list[ProjectPresetResponse]:
        res = (
            self._tbl("project_presets")  # type: ignore[attr-defined]
            .select("*, presets(name, unit, waste_percentage)")
            .eq("project_id", str(project_id))
            .order("created_at")
            .execute()
        )
        return [_to_project_preset(row) for row in res.data]

    def create_project_preset(
        self, project_id: UUID, payload: ProjectPresetCreateRequest, preset: PresetResponse
    ) -> ProjectPresetResponse:
        record = {**payload.model_dump(mode="json"), "project_id": str(project_id)}
        res = self._tbl("project_presets").insert(record).execute()  # type: ignore[attr-defined]
        joined = {
            "name": preset.name,
            "unit": preset.unit,
            "waste_percentage": preset.waste_percentage,
        }
        return _to_project_preset({**res.data[0], "presets": joined})

    def update_project_preset(
        self, item_id: UUID, payload: ProjectPresetUpdateRequest
    ) -> ProjectPresetResponse:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        self._tbl("project_presets").update(updates).eq("id", str(item_id)).execute()  # type: ignore[attr-defined]
        res = (
            self._tbl("project_presets")  # type: ignore[attr-defined]
            .select("*, presets(name, unit, waste_percentage)")
            .eq("id", str(item_id))
            .limit(1)
            .execute()
        )
        return _to_project_preset(res.data[0])

    def delete_project_preset(self, item_id: UUID) -> None:
        self._tbl("project_presets").delete().eq("id", str(item_id)).execute()  # type: ignore[attr-defined]
