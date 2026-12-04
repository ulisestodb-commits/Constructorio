"""Project-level preset material consumption, consolidated projection, and global progress."""

from collections.abc import Sequence

from app.features.audits.materials_calculator import (
    _accumulate_totals,
    _build_mesh_panels,
    _build_steel_bars,
    _round_materials_map,
)
from app.features.presets.schemas import (
    CalculatedMaterialBreakdown,
    MaterialCalculationResult,
    PresetBase,
    ProjectMaterialsSummary,
)
from app.features.presets.service import calculate_material_consumption
from app.features.projects.schedule_calculator import MilestoneScheduleInput

OBRA_GRIS_WEIGHTS: tuple[float, ...] = (12.0, 14.0, 12.0, 10.0, 6.0, 6.0)
TERMINACIONES_WEIGHTS: tuple[float, ...] = (10.0, 12.0, 10.0, 8.0)


def build_preset_calculation(
    preset: PresetBase, estimated_quantity: float, custom_waste: float | None
) -> MaterialCalculationResult:
    """Calculate rounded net/gross materials, 12m bars, and 14.4 m2 panels for one preset."""
    waste = custom_waste if custom_waste is not None else preset.waste_percentage
    raw = calculate_material_consumption(
        preset.model_copy(update={"waste_percentage": waste}), estimated_quantity
    )
    return raw.model_copy(update={"materials": _round_materials_map(raw.materials)})


def summarize_project_materials(
    calculations: Sequence[MaterialCalculationResult],
) -> ProjectMaterialsSummary:
    """Consolidate per-preset calculations into project-wide material totals."""
    totals: dict[str, CalculatedMaterialBreakdown] = {}
    steel_ml: dict[str, float] = {}
    mesh_m2: dict[str, float] = {}
    for res in calculations:
        _accumulate_totals(res, totals, steel_ml, mesh_m2)
    return ProjectMaterialsSummary(
        totals=_round_materials_map(totals),
        steel_bars_12m=_build_steel_bars(steel_ml),
        mesh_panels=_build_mesh_panels(mesh_m2),
    )


def _weighted_phase_pct(
    items: Sequence[MilestoneScheduleInput], weights: tuple[float, ...], max_pct: float
) -> float:
    if not items:
        return 0.0
    if len(items) == len(weights):
        return sum(w for m, w in zip(items, weights, strict=False) if m.status == "completed")
    completed = sum(1 for m in items if m.status == "completed")
    return (max_pct * completed) / len(items)


def calculate_global_progress(
    milestones: Sequence[MilestoneScheduleInput], latest_audit_progress: float | None
) -> float:
    """Combine Obra Gris (max 60% from audits/milestones) with completed Terminaciones (40%)."""
    grey = [m for m in milestones if getattr(m, "phase", "obra_gris") != "terminaciones"]
    finishing = [m for m in milestones if getattr(m, "phase", "obra_gris") == "terminaciones"]
    grey_pct = max(latest_audit_progress or 0.0, _weighted_phase_pct(grey, OBRA_GRIS_WEIGHTS, 60.0))
    finishing_pct = _weighted_phase_pct(finishing, TERMINACIONES_WEIGHTS, 40.0)
    return round(min(100.0, grey_pct + finishing_pct), 1)
