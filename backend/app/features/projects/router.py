"""HTTP router for projects and milestones."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.security import AuthenticatedUser, get_current_user
from app.features.projects.schemas import ProjectsModuleStatus
from app.features.projects.service import ProjectsService

router = APIRouter(prefix="/projects", tags=["projects"])


def get_projects_service() -> ProjectsService:
    """Provide projects service dependency."""
    return ProjectsService()


@router.get("/status", response_model=ProjectsModuleStatus)
async def get_projects_module_status(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[ProjectsService, Depends(get_projects_service)],
) -> ProjectsModuleStatus:
    """Placeholder authenticated route for the projects module."""
    return ProjectsModuleStatus(module=service.ping(), user_id=current_user.user_id)
