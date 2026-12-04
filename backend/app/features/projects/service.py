"""Business logic service for projects, milestone schedule propagation, and preset links."""

import logging
from datetime import UTC, date, datetime
from typing import NoReturn
from uuid import UUID

from fastapi import HTTPException, status

from app.features.projects import schemas as s
from app.features.projects.default_milestones import build_default_milestones
from app.features.projects.repository import ProjectsRepository
from app.features.projects.schedule_calculator import (
    calculate_project_schedule,
    validate_no_dependency_cycle,
)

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
            self._populate_defaults(project.id, user_id, payload.target_days)
            if payload.auto_populate_milestones
            else []
        )
        return self._build_detail(project, milestones, [])

    def get_project_detail(
        self, project_id: UUID, user_id: str, reference_date: date | None = None
    ) -> s.ProjectDetailResponse:
        """Return project details with calculated schedule projections and preset links."""
        project = self._require_access(project_id, user_id)
        milestones = self._repo.list_milestones(project_id)
        presets = self._repo.list_project_presets(project_id)
        return self._build_detail(project, milestones, presets, reference_date)

    def update_project(
        self, project_id: UUID, user_id: str, payload: s.ProjectUpdateRequest
    ) -> s.ProjectResponse:
        """Update base metadata of a project (architect role required)."""
        project = self._require_access(project_id, user_id, require_architect=True)
        if not payload.model_dump(exclude_unset=True):
            return project
        return self._repo.update_project(project_id, payload)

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
        milestones, target = self._find_milestone(project_id, milestone_id)
        if "depends_on_milestone_id" in payload.model_fields_set:
            self._validate_parent(milestones, milestone_id, payload.depends_on_milestone_id)
        completed_at, set_completed = self._resolve_completed_at(target, payload)
        updated = self._repo.update_milestone(milestone_id, payload, completed_at, set_completed)
        merged = [updated if m.id == milestone_id else m for m in milestones]
        detail = self._build_detail(project, merged, [])
        return next(m for m in detail.milestones if m.id == milestone_id)

    def delete_milestone(self, project_id: UUID, milestone_id: UUID, user_id: str) -> None:
        """Delete a milestone from the project (architect role required)."""
        self._require_access(project_id, user_id, require_architect=True)
        self._find_milestone(project_id, milestone_id)
        self._repo.delete_milestone(milestone_id)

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
        assigned = self._repo.list_project_presets(project_id)
        if any(item.preset_id == payload.preset_id for item in assigned):
            _abort(status.HTTP_409_CONFLICT, "Preset already assigned to this project.")
        return self._repo.create_project_preset(project_id, payload, preset)

    def update_project_preset(
        self, project_id: UUID, item_id: UUID, user_id: str, payload: s.ProjectPresetUpdateRequest
    ) -> s.ProjectPresetResponse:
        """Update estimated quantity or custom waste on a project preset link."""
        self._require_access(project_id, user_id, require_architect=True)
        existing = self._find_project_preset(project_id, item_id)
        if not payload.model_dump(exclude_unset=True):
            return existing
        return self._repo.update_project_preset(item_id, payload)

    def delete_project_preset(self, project_id: UUID, item_id: UUID, user_id: str) -> None:
        """Remove a preset assignment from the project."""
        self._require_access(project_id, user_id, require_architect=True)
        self._find_project_preset(project_id, item_id)
        self._repo.delete_project_preset(item_id)

    def _find_milestone(
        self, project_id: UUID, milestone_id: UUID
    ) -> tuple[list[s.MilestoneRecord], s.MilestoneRecord]:
        milestones = self._repo.list_milestones(project_id)
        target = next((m for m in milestones if m.id == milestone_id), None)
        if target is None:
            _abort(status.HTTP_404_NOT_FOUND, "Milestone not found.")
        return milestones, target

    def _find_project_preset(self, project_id: UUID, item_id: UUID) -> s.ProjectPresetResponse:
        presets = self._repo.list_project_presets(project_id)
        item = next((i for i in presets if i.id == item_id), None)
        if item is None:
            _abort(status.HTTP_404_NOT_FOUND, "Project preset not found.")
        return item

    def _populate_defaults(
        self, project_id: UUID, user_id: str, target_days: int
    ) -> list[s.MilestoneRecord]:
        key_to_id: dict[str, UUID] = {}
        created: list[s.MilestoneRecord] = []
        for spec in build_default_milestones(target_days):
            parent_id = key_to_id[spec.depends_on_key] if spec.depends_on_key else None
            req = s.MilestoneCreateRequest(
                name=spec.name, target_day=spec.target_day,
                depends_on_milestone_id=parent_id, validation_type=spec.validation_type,
            )
            item = self._repo.create_milestone(project_id, user_id, req)
            key_to_id[spec.key] = item.id
            created.append(item)
        return created

    def _require_access(
        self, project_id: UUID, user_id: str, require_architect: bool = False
    ) -> s.ProjectResponse:
        project = self._repo.get_project(project_id)
        if project is None:
            _abort(status.HTTP_404_NOT_FOUND, "Project not found.")
        role = self._repo.get_member_role(project_id, user_id)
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
        validate_no_dependency_cycle(milestones, milestone_id, parent_id)

    @staticmethod
    def _resolve_completed_at(
        target: s.MilestoneRecord, payload: s.MilestoneUpdateRequest
    ) -> tuple[datetime | None, bool]:
        if payload.status == "completed":
            return (target.completed_at or datetime.now(tz=UTC), True)
        return (None, True) if payload.status is not None else (None, False)

    @staticmethod
    def _build_detail(
        project: s.ProjectResponse, milestones: list[s.MilestoneRecord],
        presets: list[s.ProjectPresetResponse], reference_date: date | None = None,
    ) -> s.ProjectDetailResponse:
        summary = calculate_project_schedule(
            project.start_date, project.target_days, milestones, reference_date
        )
        return s.ProjectDetailResponse.assemble(project, milestones, presets, summary)
