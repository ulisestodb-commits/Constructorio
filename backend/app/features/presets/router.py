"""HTTP router for construction presets."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Response, status

from app.core.database import get_supabase_client
from app.core.security import AuthenticatedUser, get_current_user
from app.features.presets.repository import SupabasePresetsRepository
from app.features.presets.schemas import (
    PresetCategory,
    PresetCreateRequest,
    PresetResponse,
    PresetUpdateRequest,
)
from app.features.presets.service import PresetsService

router = APIRouter(prefix="/presets", tags=["presets"])


def get_presets_service(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> PresetsService:
    """Provide presets service bound to the authenticated user's DB client."""
    client = get_supabase_client(access_token=current_user.access_token)
    return PresetsService(repository=SupabasePresetsRepository(client))


@router.get("", response_model=list[PresetResponse])
async def list_presets(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PresetsService, Depends(get_presets_service)],
    category: Annotated[PresetCategory | None, Query()] = None,
) -> list[PresetResponse]:
    """List user's presets, cloning standard recipes on first access."""
    return service.list_presets(user_id=current_user.user_id, category=category)


@router.post("/restore-defaults", response_model=list[PresetResponse])
async def restore_default_presets(
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PresetsService, Depends(get_presets_service)],
) -> list[PresetResponse]:
    """Restore or re-insert standard recipes for the authenticated user."""
    return service.restore_defaults(user_id=current_user.user_id)


@router.post("", response_model=PresetResponse, status_code=status.HTTP_201_CREATED)
async def create_preset(
    payload: PresetCreateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PresetsService, Depends(get_presets_service)],
) -> PresetResponse:
    """Create a custom preset for the authenticated user."""
    return service.create_preset(user_id=current_user.user_id, payload=payload)


@router.patch("/{preset_id}", response_model=PresetResponse)
async def update_preset(
    preset_id: UUID,
    payload: PresetUpdateRequest,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PresetsService, Depends(get_presets_service)],
) -> PresetResponse:
    """Update a custom preset owned by the authenticated user."""
    return service.update_preset(
        user_id=current_user.user_id,
        preset_id=preset_id,
        payload=payload,
    )


@router.delete("/{preset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_preset(
    preset_id: UUID,
    current_user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    service: Annotated[PresetsService, Depends(get_presets_service)],
) -> Response:
    """Delete a custom preset owned by the authenticated user."""
    service.delete_preset(user_id=current_user.user_id, preset_id=preset_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
