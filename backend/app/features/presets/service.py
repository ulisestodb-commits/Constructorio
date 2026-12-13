"""Business logic service for construction presets, cloning, and material calculation."""

import logging
import math
from uuid import UUID

from fastapi import HTTPException, status

from app.features.presets.default_presets import DEFAULT_PRESETS
from app.features.presets.repository import PresetsRepository
from app.features.presets.schemas import (
    CalculatedMaterialBreakdown,
    MaterialCalculationResult,
    MeshPanelRequirement,
    PresetBase,
    PresetCategory,
    PresetCreateRequest,
    PresetResponse,
    PresetUpdateRequest,
    SteelBarRequirement,
)

logger = logging.getLogger(__name__)
COMMERCIAL_BAR_LENGTH_METERS = 12.0
COMMERCIAL_MESH_PANEL_M2 = 14.4
STEEL_KEY_PREFIX = "acero_"
STEEL_KEY_SUFFIX = "_ml"
MESH_KEY_PREFIX = "malla_electrosoldada_"
MESH_KEY_SUFFIX = "_m2"


def _is_linear_steel_key(material_key: str) -> bool:
    """Detect steel reinforcement keys expressed in linear meters."""
    return material_key.startswith(STEEL_KEY_PREFIX) and material_key.endswith(STEEL_KEY_SUFFIX)


def _is_mesh_key(material_key: str) -> bool:
    """Detect welded mesh keys expressed in square meters."""
    return material_key.startswith(MESH_KEY_PREFIX) and material_key.endswith(MESH_KEY_SUFFIX)


def calculate_material_consumption(
    preset: PresetBase, quantity: float
) -> MaterialCalculationResult:
    """Calculate net, waste-adjusted, 12m steel bars, and 14.4 m2 mesh panels."""
    if quantity <= 0:
        raise ValueError("Quantity must be greater than zero.")
    waste_multiplier = 1.0 + (preset.waste_percentage / 100.0)
    materials: dict[str, CalculatedMaterialBreakdown] = {}
    steel_bars: dict[str, SteelBarRequirement] = {}
    mesh_panels: dict[str, MeshPanelRequirement] = {}
    for key, base_qty in preset.base_consumption_json.items():
        net_qty = round(base_qty * quantity, 4)
        gross_qty = round(net_qty * waste_multiplier, 4)
        materials[key] = CalculatedMaterialBreakdown(net_quantity=net_qty, gross_quantity=gross_qty)
        if _is_linear_steel_key(key):
            bars = math.ceil(round(gross_qty, 6) / COMMERCIAL_BAR_LENGTH_METERS)
            steel_bars[key] = SteelBarRequirement(total_ml=gross_qty, commercial_bars_12m=bars)
        elif _is_mesh_key(key):
            panels = math.ceil(round(gross_qty, 6) / COMMERCIAL_MESH_PANEL_M2)
            mesh_panels[key] = MeshPanelRequirement(total_m2=gross_qty, commercial_panels=panels)
    return MaterialCalculationResult(
        preset_name=preset.name, unit=preset.unit, quantity=quantity,
        waste_percentage=preset.waste_percentage, materials=materials,
        steel_bars_12m=steel_bars, mesh_panels=mesh_panels,
    )


class PresetsService:
    """Handles user-owned construction presets with on-demand default cloning."""

    def __init__(self, repository: PresetsRepository) -> None:
        self._repo = repository

    def list_presets(
        self, user_id: str, category: PresetCategory | None = None
    ) -> list[PresetResponse]:
        """Return user's presets, cloning standard defaults on first access if empty."""
        if self._repo.count_by_user(user_id) == 0:
            self._repo.bulk_create(user_id=user_id, payloads=DEFAULT_PRESETS)
        return self._repo.list_by_user(user_id=user_id, category=category)

    def restore_defaults(self, user_id: str) -> list[PresetResponse]:
        """Restore standard presets for the user without breaking linked project_presets."""
        existing = self._repo.list_by_user(user_id=user_id)
        by_name = {item.name.strip().lower(): item for item in existing}
        to_insert: list[PresetCreateRequest] = []
        for default in DEFAULT_PRESETS:
            match = by_name.get(default.name.strip().lower())
            if match is not None:
                self._repo.update(
                    user_id=user_id,
                    preset_id=match.id,
                    payload=PresetUpdateRequest(
                        category=default.category,
                        unit=default.unit,
                        base_consumption_json=default.base_consumption_json,
                        waste_percentage=default.waste_percentage,
                    ),
                )
            else:
                to_insert.append(default)
        if to_insert:
            self._repo.bulk_create(user_id=user_id, payloads=to_insert)
        return self._repo.list_by_user(user_id=user_id)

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
        return self._repo.update(user_id=user_id, preset_id=preset_id, payload=payload)

    def delete_preset(self, user_id: str, preset_id: UUID) -> None:
        """Delete a user-owned preset while blocking global or foreign presets."""
        self._get_owned_preset(user_id=user_id, preset_id=preset_id)
        self._repo.delete(user_id=user_id, preset_id=preset_id)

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
