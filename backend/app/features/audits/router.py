"""HTTP router for site audits."""

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.security import AuthenticatedUser, get_current_user
from app.features.audits.schemas import AuditsModuleStatus
from app.features.audits.service import AuditsService

router = APIRouter(prefix="/audits", tags=["audits"])


def get_audits_service() -> AuditsService:
    """Provide audits service dependency."""
    return AuditsService()


@router.get("/status", response_model=AuditsModuleStatus)
async def get_audits_module_status(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[AuditsService, Depends(get_audits_service)],
) -> AuditsModuleStatus:
    """Placeholder authenticated route for the audits module."""
    return AuditsModuleStatus(module=service.ping(), user_id=current_user.user_id)
