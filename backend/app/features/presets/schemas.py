"""Pydantic schemas for construction presets, waste coefficients, and material calculations."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, NonNegativeFloat, field_validator

PresetCategory = Literal[
    "foundations",
    "structure",
    "masonry",
    "roofing",
    "subfloors",
    "plastering",
]
PresetUnit = Literal["m2", "m3", "ml"]

MaterialConsumptionMap = dict[str, NonNegativeFloat]


def _validate_material_map(values: MaterialConsumptionMap) -> MaterialConsumptionMap:
    """Ensure material keys are non-empty identifiers."""
    cleaned: MaterialConsumptionMap = {}
    for key, qty in values.items():
        stripped = key.strip()
        if not stripped:
            raise ValueError("Material keys must be non-empty strings.")
        cleaned[stripped] = qty
    return cleaned


class PresetBase(BaseModel):
    """Shared fields for preset creation and calculation."""

    name: str = Field(min_length=2, max_length=120)
    category: PresetCategory
    unit: PresetUnit
    base_consumption_json: MaterialConsumptionMap = Field(min_length=1)
    waste_percentage: NonNegativeFloat = Field(le=100)

    @field_validator("base_consumption_json")
    @classmethod
    def validate_materials(cls, value: MaterialConsumptionMap) -> MaterialConsumptionMap:
        """Validate all material keys in the recipe."""
        return _validate_material_map(value)


class PresetCreateRequest(PresetBase):
    """Payload to create or clone a user-owned preset."""


class PresetUpdateRequest(BaseModel):
    """Partial payload to update a user-owned preset."""

    name: str | None = Field(default=None, min_length=2, max_length=120)
    category: PresetCategory | None = None
    unit: PresetUnit | None = None
    base_consumption_json: MaterialConsumptionMap | None = Field(default=None, min_length=1)
    waste_percentage: NonNegativeFloat | None = Field(default=None, le=100)

    @field_validator("base_consumption_json")
    @classmethod
    def validate_materials(
        cls, value: MaterialConsumptionMap | None
    ) -> MaterialConsumptionMap | None:
        """Validate material keys when provided in a patch request."""
        if value is None:
            return None
        return _validate_material_map(value)


class PresetResponse(PresetBase):
    """Preset representation returned by the API."""

    id: UUID
    user_id: UUID | None = None
    is_default: bool
    created_at: datetime | None = None
    updated_at: datetime | None = None


class CalculatedMaterialBreakdown(BaseModel):
    """Net, waste-adjusted, consumed, and commercial corralón quantities."""

    net_quantity: NonNegativeFloat
    gross_quantity: NonNegativeFloat
    consumed_quantity: NonNegativeFloat = 0.0
    consumed_percentage: float = Field(default=0.0, ge=0, le=100)
    commercial_presentation: str | None = None


class SteelBarRequirement(BaseModel):
    """Linear steel requirement converted to commercial 12 m bars."""

    total_ml: NonNegativeFloat
    commercial_bars_12m: int = Field(ge=0)
    bar_length_m: int = 12


class MeshPanelRequirement(BaseModel):
    """Welded mesh area converted to commercial 2.40 x 6 m (14.4 m2) panels."""

    total_m2: NonNegativeFloat
    commercial_panels: int = Field(ge=0)
    panel_area_m2: float = 14.4


class MaterialCalculationResult(BaseModel):
    """Full material consumption breakdown for a preset and target quantity."""

    preset_name: str
    unit: PresetUnit
    quantity: float = Field(gt=0)
    waste_percentage: NonNegativeFloat
    materials: dict[str, CalculatedMaterialBreakdown]
    steel_bars_12m: dict[str, SteelBarRequirement]
    mesh_panels: dict[str, MeshPanelRequirement] = Field(default_factory=dict)


class ProjectMaterialsSummary(BaseModel):
    """Consolidated projected materials across all presets assigned to a project."""

    totals: dict[str, CalculatedMaterialBreakdown] = Field(default_factory=dict)
    steel_bars_12m: dict[str, SteelBarRequirement] = Field(default_factory=dict)
    mesh_panels: dict[str, MeshPanelRequirement] = Field(default_factory=dict)
