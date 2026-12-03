"""Business logic service for construction presets and material calculation."""

import logging
import math
from typing import Protocol
from uuid import UUID

from fastapi import HTTPException, status

from app.features.presets.schemas import (
    CalculatedMaterialBreakdown,
    MaterialCalculationResult,
    PresetBase,
    PresetCategory,
    PresetCreateRequest,
    PresetResponse,
    PresetUpdateRequest,
    SteelBarRequirement,
)

logger = logging.getLogger(__name__)
COMMERCIAL_BAR_LENGTH_METERS = 12.0
STEEL_KEY_PREFIX = "acero_"
STEEL_KEY_SUFFIX = "_ml"


class PresetsRepository(Protocol):
    """Persistence contract for reading and mutating construction presets."""

    def list_accessible(
        self, user_id: str, category: PresetCategory | None = None
    ) -> list[PresetResponse]: ...

    def get_by_id(self, preset_id: UUID) -> PresetResponse | None: ...

    def create(self, user_id: str, payload: PresetCreateRequest) -> PresetResponse: ...

    def update(self, preset_id: UUID, payload: PresetUpdateRequest) -> PresetResponse: ...

    def delete(self, preset_id: UUID) -> None: ...


class SupabasePresetsRepository:
    """Supabase PostgREST implementation of PresetsRepository."""

    def __init__(self, db_client: object) -> None:
        self._db = db_client

    def list_accessible(
        self, user_id: str, category: PresetCategory | None = None
    ) -> list[PresetResponse]:
        query = (
            self._db.table("presets")  # type: ignore[attr-defined]
            .select("*")
            .or_(f"is_default.eq.true,user_id.eq.{user_id}")
        )
        if category is not None:
            query = query.eq("category", category)
        response = query.order("category").order("name").execute()
        return [PresetResponse.model_validate(row) for row in response.data]

    def get_by_id(self, preset_id: UUID) -> PresetResponse | None:
        response = (
            self._db.table("presets")  # type: ignore[attr-defined]
            .select("*")
            .eq("id", str(preset_id))
            .limit(1)
            .execute()
        )
        if not response.data:
            return None
        return PresetResponse.model_validate(response.data[0])

    def create(self, user_id: str, payload: PresetCreateRequest) -> PresetResponse:
        record = {
            **payload.model_dump(mode="json"),
            "user_id": user_id,
            "is_default": False,
        }
        response = self._db.table("presets").insert(record).execute()  # type: ignore[attr-defined]
        return PresetResponse.model_validate(response.data[0])

    def update(self, preset_id: UUID, payload: PresetUpdateRequest) -> PresetResponse:
        updates = payload.model_dump(exclude_unset=True, mode="json")
        response = (
            self._db.table("presets")  # type: ignore[attr-defined]
            .update(updates)
            .eq("id", str(preset_id))
            .execute()
        )
        return PresetResponse.model_validate(response.data[0])

    def delete(self, preset_id: UUID) -> None:
        self._db.table("presets").delete().eq("id", str(preset_id)).execute()  # type: ignore[attr-defined]


def _is_linear_steel_key(material_key: str) -> bool:
    """Detect steel reinforcement keys expressed in linear meters."""
    return material_key.startswith(STEEL_KEY_PREFIX) and material_key.endswith(STEEL_KEY_SUFFIX)


def calculate_material_consumption(
    preset: PresetBase, quantity: float
) -> MaterialCalculationResult:
    """Calculate net, waste-adjusted, and 12m commercial steel bar quantities."""
    if quantity <= 0:
        raise ValueError("Quantity must be greater than zero.")

    waste_multiplier = 1.0 + (preset.waste_percentage / 100.0)
    materials: dict[str, CalculatedMaterialBreakdown] = {}
    steel_bars: dict[str, SteelBarRequirement] = {}

    for key, base_qty in preset.base_consumption_json.items():
        net_qty = round(base_qty * quantity, 4)
        gross_qty = round(net_qty * waste_multiplier, 4)
        materials[key] = CalculatedMaterialBreakdown(
            net_quantity=net_qty,
            gross_quantity=gross_qty,
        )
        if _is_linear_steel_key(key):
            bars_needed = math.ceil(gross_qty / COMMERCIAL_BAR_LENGTH_METERS)
            steel_bars[key] = SteelBarRequirement(
                total_ml=gross_qty,
                commercial_bars_12m=bars_needed,
            )

    return MaterialCalculationResult(
        preset_name=preset.name,
        unit=preset.unit,
        quantity=quantity,
        waste_percentage=preset.waste_percentage,
        materials=materials,
        steel_bars_12m=steel_bars,
    )


class PresetsService:
    """Handles global and tenant construction presets."""

    def __init__(self, repository: PresetsRepository) -> None:
        self._repo = repository

    def list_presets(
        self, user_id: str, category: PresetCategory | None = None
    ) -> list[PresetResponse]:
        """Return default global presets combined with the user's custom presets."""
        return self._repo.list_accessible(user_id=user_id, category=category)

    def create_preset(self, user_id: str, payload: PresetCreateRequest) -> PresetResponse:
        """Create a custom preset owned by the authenticated user."""
        return self._repo.create(user_id=user_id, payload=payload)

    def update_preset(
        self, user_id: str, preset_id: UUID, payload: PresetUpdateRequest
    ) -> PresetResponse:
        """Update a user-owned preset while blocking global or foreign presets."""
        existing = self._get_owned_preset(user_id=user_id, preset_id=preset_id)
        if not payload.model_dump(exclude_unset=True):
            return existing
        return self._repo.update(preset_id=preset_id, payload=payload)

    def delete_preset(self, user_id: str, preset_id: UUID) -> None:
        """Delete a user-owned preset while blocking global or foreign presets."""
        self._get_owned_preset(user_id=user_id, preset_id=preset_id)
        self._repo.delete(preset_id=preset_id)

    def _get_owned_preset(self, user_id: str, preset_id: UUID) -> PresetResponse:
        """Fetch preset and enforce tenant ownership (403 on global or foreign presets)."""
        preset = self._repo.get_by_id(preset_id)
        if preset is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Preset not found.",
            )
        if preset.is_default or str(preset.user_id) != user_id:
            logger.warning(
                "User %s attempted unauthorized mutation on preset %s",
                user_id,
                preset_id,
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot modify or delete a global or another user's preset.",
            )
        return preset
