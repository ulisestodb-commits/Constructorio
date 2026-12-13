"""Business logic service for projects, milestone schedule propagation, and preset links."""

import logging
from datetime import date
from typing import NoReturn
from uuid import UUID

from fastapi import HTTPException, status

from app.features.projects import schedule_calculator as sc
from app.features.projects import schemas as s
from app.features.projects.default_milestones import build_default_milestones
from app.features.projects.materials_projection import resolve_milestone_progress_sync
from app.features.projects.repository import DuplicateProjectPresetError, ProjectsRepository

logger = logging.getLogger(__name__)


def _abort(code: int, detail: str) -> NoReturn:
    raise HTTPException(status_code=code, detail=detail)


class ProjectsService:
    """Orchestrates project lifecycle, milestone dependencies, and project preset links."""

    def __init__(self, repository: ProjectsRepository) -> None:
        self._repo = repository

    def list_projects(self, user_id: str) -> list[s.ProjectResponse]:
        """List projects where the authenticated user is a member."""
        return self._repo.list_projects_for_user(user_id)

    def create_project(
        self, user_id: str, payload: s.ProjectCreateRequest
    ) -> s.ProjectDetailResponse:
        """Create a project and optionally populate scaled standard milestones."""
        project = self._repo.create_project(user_id, payload)
        milestones = (
            self._populate_defaults(project.id, user_id, payload.target_days, payload.project_type)
            if payload.auto_populate_milestones else []
        )
        return self._build_detail(project, milestones, [])

    def get_project_detail(
        self, project_id: UUID, user_id: str, reference_date: date | None = None
    ) -> s.ProjectDetailResponse:
        """Return project details with calculated schedule projections and preset links."""
        project = self._require_access(project_id, user_id)
        return self._build_detail(
            project, self._repo.list_milestones(project_id),
            self._repo.list_project_presets(project_id), reference_date,
            self._repo.get_latest_audit_progress(project_id),
        )

    def update_project(
        self, project_id: UUID, user_id: str, payload: s.ProjectUpdateRequest
    ) -> s.ProjectResponse:
        """Update base metadata of a project owned by the authenticated architect."""
        project = self._require_access(project_id, user_id, True, not_found_if_outsider=True)
        if str(project.user_id) != user_id:
            _abort(status.HTTP_404_NOT_FOUND, "Project not found.")
        if not payload.model_dump(exclude_unset=True):
            return project
        updated = self._repo.update_project(project_id, user_id, payload)
        return updated if updated else _abort(status.HTTP_404_NOT_FOUND, "Project not found.")

    def create_milestone(
        self, project_id: UUID, user_id: str, payload: s.MilestoneCreateRequest
    ) -> s.EnrichedMilestoneResponse:
        """Add a custom milestone while enforcing same-project dependency and acyclicity."""
        project = self._require_access(project_id, user_id, require_architect=True)
        milestones = self._repo.list_milestones(project_id)
        self._validate_parent(milestones, None, payload.depends_on_milestone_id)
        created = self._repo.create_milestone(project_id, user_id, payload)
        detail = self._build_detail(project, [*milestones, created], [])
        return next(m for m in detail.milestones if m.id == created.id)

    def update_milestone(
        self, project_id: UUID, milestone_id: UUID, user_id: str, payload: s.MilestoneUpdateRequest
    ) -> s.EnrichedMilestoneResponse:
        """Edit milestone fields, validate dependency acyclicity, and manage completed_at."""
        project = self._require_access(project_id, user_id, require_architect=True)
        milestones = self._repo.list_milestones(project_id)
        target = next((m for m in milestones if m.id == milestone_id), None)
        if target is None:
            _abort(status.HTTP_404_NOT_FOUND, "Milestone not found.")
        if "depends_on_milestone_id" in payload.model_fields_set:
            self._validate_parent(milestones, milestone_id, payload.depends_on_milestone_id)
        next_status, next_pct, done_at, set_done = resolve_milestone_progress_sync(
            target.status, target.progress_percentage, target.completed_at,
            payload.status, payload.progress_percentage, payload.completed_at,
            "completed_at" in payload.model_fields_set,
        )
        synced = self._merge_sync_fields(payload, next_status, next_pct)
        updated = self._repo.update_milestone(project_id, milestone_id, synced, done_at, set_done)
        merged = [updated if m.id == milestone_id else m for m in milestones]
        detail = self._build_detail(project, merged, [])
        return next(m for m in detail.milestones if m.id == milestone_id)

    def delete_milestone(self, project_id: UUID, milestone_id: UUID, user_id: str) -> None:
        """Delete a milestone from the project (architect role required)."""
        self._require_access(project_id, user_id, require_architect=True)
        if not self._repo.delete_milestone(project_id, milestone_id):
            _abort(status.HTTP_404_NOT_FOUND, "Milestone not found.")

    def add_project_preset(
        self, project_id: UUID, user_id: str, payload: s.ProjectPresetCreateRequest
    ) -> s.ProjectPresetResponse:
        """Link an accessible preset to the project with estimated quantity and optional waste."""
        self._require_access(project_id, user_id, require_architect=True)
        preset = self._repo.get_preset(payload.preset_id)
        if preset is None:
            _abort(status.HTTP_404_NOT_FOUND, "Preset not found.")
        if not preset.is_default and str(preset.user_id) != user_id:
            _abort(status.HTTP_403_FORBIDDEN, "Cannot use another user's private preset.")
        try:
            return self._repo.create_project_preset(project_id, payload, preset)
        except DuplicateProjectPresetError as exc:
            _abort(status.HTTP_409_CONFLICT, str(exc))

    def update_project_preset(
        self, project_id: UUID, item_id: UUID, user_id: str, payload: s.ProjectPresetUpdateRequest
    ) -> s.ProjectPresetResponse:
        """Update estimated quantity or custom waste on a project preset link."""
        self._require_access(project_id, user_id, require_architect=True)
        updated = self._repo.update_project_preset(project_id, item_id, payload)
        if updated is None:
            _abort(status.HTTP_404_NOT_FOUND, "Project preset not found.")
        return updated

    def delete_project_preset(self, project_id: UUID, item_id: UUID, user_id: str) -> None:
        """Remove a preset assignment from the project."""
        self._require_access(project_id, user_id, require_architect=True)
        if not self._repo.delete_project_preset(project_id, item_id):
            _abort(status.HTTP_404_NOT_FOUND, "Project preset not found.")

    def _populate_defaults(
        self, project_id: UUID, user_id: str, target_days: int,
        project_type: s.ProjectType = "obra_nueva",
    ) -> list[s.MilestoneRecord]:
        key_to_id: dict[str, UUID] = {}
        created: list[s.MilestoneRecord] = []
        for spec in build_default_milestones(target_days, project_type):
            parent_id = key_to_id[spec.depends_on_key] if spec.depends_on_key else None
            req = s.MilestoneCreateRequest(
                name=spec.name, target_day=spec.target_day,
                depends_on_milestone_id=parent_id, validation_type=spec.validation_type,
                phase=spec.phase,
            )
            item = self._repo.create_milestone(project_id, user_id, req)
            key_to_id[spec.key] = item.id
            created.append(item)
        return created

    def _require_access(
        self, project_id: UUID, user_id: str,
        require_architect: bool = False, not_found_if_outsider: bool = False,
    ) -> s.ProjectResponse:
        found = self._repo.get_project_with_role(project_id, user_id)
        if found is None or (not_found_if_outsider and found[1] is None):
            _abort(status.HTTP_404_NOT_FOUND, "Project not found.")
        project, role = found
        if role is None:
            _abort(status.HTTP_403_FORBIDDEN, "Project access denied.")
        if require_architect and role != "architect":
            logger.warning("User %s rejected: architect required on %s", user_id, project_id)
            _abort(status.HTTP_403_FORBIDDEN, "Architect role required.")
        return project

    @staticmethod
    def _validate_parent(
        milestones: list[s.MilestoneRecord], milestone_id: UUID | None, parent_id: UUID | None
    ) -> None:
        if parent_id is None:
            return
        if not any(m.id == parent_id for m in milestones):
            _abort(status.HTTP_400_BAD_REQUEST, "Dependency milestone not found in project.")
        sc.validate_no_dependency_cycle(milestones, milestone_id, parent_id)

    @staticmethod
    def _merge_sync_fields(
        payload: s.MilestoneUpdateRequest, next_status: str | None, next_pct: float | None
    ) -> s.MilestoneUpdateRequest:
        data = payload.model_dump(exclude_unset=True)
        if next_status is not None:
            data["status"] = next_status
        if next_pct is not None:
            data["progress_percentage"] = next_pct
        return s.MilestoneUpdateRequest.model_validate(data)

    @staticmethod
    def _build_detail(
        project: s.ProjectResponse, milestones: list[s.MilestoneRecord],
        presets: list[s.ProjectPresetResponse], reference_date: date | None = None,
        latest_audit_progress: float | None = None,
    ) -> s.ProjectDetailResponse:
        summary = sc.calculate_project_schedule(
            project.start_date, project.target_days, milestones, reference_date)
        return s.ProjectDetailResponse.assemble(
            project, milestones, presets, summary, latest_audit_progress)
