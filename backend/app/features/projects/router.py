"""HTTP router for projects, milestones, and project preset assignments."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from app.core.database import get_supabase_client
from app.core.security import AuthenticatedUser, get_current_user
from app.features.projects.repository import SupabaseProjectsRepository
from app.features.projects.schemas import (
    EnrichedMilestoneResponse,
    MilestoneCreateRequest,
    MilestoneUpdateRequest,
    ProjectCreateRequest,
    ProjectDetailResponse,
    ProjectPresetCreateRequest,
    ProjectPresetResponse,
    ProjectPresetUpdateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
)
from app.features.projects.service import ProjectsService

router = APIRouter(prefix="/projects", tags=["projects"])


def get_projects_service(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> ProjectsService:
    """Provide projects service bound to the authenticated user's DB client."""
    client = get_supabase_client(access_token=current_user.access_token)
    return ProjectsService(repository=SupabaseProjectsRepository(client))


@router.post("", response_model=ProjectDetailResponse, status_code=status.HTTP_201_CREATED)
async def create_project(
    payload: ProjectCreateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> ProjectDetailResponse:
    """Create a project and populate standard milestones unless disabled."""
    return service.create_project(user_id=current_user.user_id, payload=payload)


@router.get("", response_model=list[ProjectResponse])
async def list_projects(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> list[ProjectResponse]:
    """List projects where the authenticated user is a member."""
    return service.list_projects(user_id=current_user.user_id)


@router.get("/{project_id}", response_model=ProjectDetailResponse)
async def get_project_detail(
    project_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
    reference_date: Annotated[date | None, Query()] = None,
) -> ProjectDetailResponse:
    """Get project details with cascaded milestone schedule and assigned presets."""
    return service.get_project_detail(
        project_id=project_id,
        user_id=current_user.user_id,
        reference_date=reference_date,
    )


@router.patch("/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: UUID,
    payload: ProjectUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> ProjectResponse:
    """Update base project metadata."""
    return service.update_project(
        project_id=project_id,
        user_id=current_user.user_id,
        payload=payload,
    )


@router.post(
    "/{project_id}/milestones",
    response_model=EnrichedMilestoneResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_milestone(
    project_id: UUID,
    payload: MilestoneCreateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> EnrichedMilestoneResponse:
    """Add a custom milestone to a project."""
    return service.create_milestone(
        project_id=project_id,
        user_id=current_user.user_id,
        payload=payload,
    )


@router.patch(
    "/{project_id}/milestones/{milestone_id}",
    response_model=EnrichedMilestoneResponse,
)
async def update_milestone(
    project_id: UUID,
    milestone_id: UUID,
    payload: MilestoneUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> EnrichedMilestoneResponse:
    """Update milestone properties, dependency, or status."""
    return service.update_milestone(
        project_id=project_id,
        milestone_id=milestone_id,
        user_id=current_user.user_id,
        payload=payload,
    )


@router.delete("/{project_id}/milestones/{milestone_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_milestone(
    project_id: UUID,
    milestone_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> Response:
    """Delete a milestone from a project."""
    service.delete_milestone(
        project_id=project_id,
        milestone_id=milestone_id,
        user_id=current_user.user_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{project_id}/presets",
    response_model=ProjectPresetResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_project_preset(
    project_id: UUID,
    payload: ProjectPresetCreateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> ProjectPresetResponse:
    """Assign a preset from the catalog to the project."""
    return service.add_project_preset(
        project_id=project_id,
        user_id=current_user.user_id,
        payload=payload,
    )


@router.patch("/{project_id}/presets/{item_id}", response_model=ProjectPresetResponse)
async def update_project_preset(
    project_id: UUID,
    item_id: UUID,
    payload: ProjectPresetUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> ProjectPresetResponse:
    """Update quantity or custom waste percentage for a project preset."""
    return service.update_project_preset(
        project_id=project_id,
        item_id=item_id,
        user_id=current_user.user_id,
        payload=payload,
    )


@router.delete("/{project_id}/presets/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project_preset(
    project_id: UUID,
    item_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> Response:
    """Remove a preset assignment from the project."""
    service.delete_project_preset(
        project_id=project_id,
        item_id=item_id,
        user_id=current_user.user_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
