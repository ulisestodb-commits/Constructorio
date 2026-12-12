"""Project-level preset materials, consumed vs. total projection, commercial packs, and progress."""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol

from app.features.audits.materials_calculator import (
    _accumulate_totals,
    _build_mesh_panels,
    _build_steel_bars,
    _round_materials_map,
    _round_quantity,
)
from app.features.presets.schemas import (
    CalculatedMaterialBreakdown,
    MaterialCalculationResult,
    PresetBase,
    ProjectMaterialsSummary,
)
from app.features.presets.service import calculate_material_consumption
from app.features.projects.schedule_calculator import MilestoneScheduleInput

CATEGORY_TO_OBRA_GRIS_INDEX: dict[str, int] = {
    "foundations": 0, "structure": 1, "masonry": 1,
    "roofing": 2, "subfloors": 4, "plastering": 5,
}
PHASE_WEIGHTS_BY_PROJECT_TYPE: dict[str, tuple[float, float]] = {
    "obra_nueva": (0.6, 0.4),
    "remodelacion": (0.5, 0.5),
}


@dataclass(frozen=True)
class CommercialPackSpec:
    """Argentine corralón commercial pack definition for a material key."""
    pack_size: float
    singular: str
    plural: str
    unit_singular: str | None = None
    unit_plural: str | None = None

_P = CommercialPackSpec
COMMERCIAL_PACKAGING: dict[str, CommercialPackSpec] = {
    "arena_m3": _P(1.0, "bolsón (1 m³)", "bolsones (1 m³)"),
    "piedra_partida_m3": _P(1.0, "bolsón (1 m³)", "bolsones (1 m³)"),
    "cascote_triturado_m3": _P(1.0, "bolsón (1 m³)", "bolsones (1 m³)"),
    "cemento_bolsas_25kg": _P(56.0, "pallet (56 bolsas)", "pallets (56 bolsas)", "bolsa", "bolsas"),
    "cemento_bolsas_50kg": _P(40.0, "pallet (40 bolsas)", "pallets (40 bolsas)", "bolsa", "bolsas"),
    "cal_hidraulica_bolsas_25kg": _P(
        56.0, "pallet (56 bolsas)", "pallets (56 bolsas)", "bolsa", "bolsas"
    ),
    "revoque_monocapa_bolsas_30kg": _P(
        48.0, "pallet (48 bolsas)", "pallets (48 bolsas)", "bolsa", "bolsas"
    ),
    "ladrillo_hueco_18_u": _P(90.0, "pallet (90 u.)", "pallets (90 u.)", "unidad", "unidades"),
    "ladrillo_hueco_12_u": _P(144.0, "pallet (144 u.)", "pallets (144 u.)", "unidad", "unidades"),
    "ladrillo_comun_u": _P(500.0, "pallet (500 u.)", "pallets (500 u.)", "unidad", "unidades"),
    "acero_6mm_ml": _P(12.0, "barra (12 m)", "barras (12 m)"),
    "acero_8mm_ml": _P(12.0, "barra (12 m)", "barras (12 m)"),
    "acero_10mm_ml": _P(12.0, "barra (12 m)", "barras (12 m)"),
    "acero_12mm_ml": _P(12.0, "barra (12 m)", "barras (12 m)"),
    "acero_16mm_ml": _P(12.0, "barra (12 m)", "barras (12 m)"),
    "perfil_c_galvanizado_ml": _P(12.0, "perfil (12 m)", "perfiles (12 m)"),
    "malla_electrosoldada_6mm_m2": _P(14.4, "panel (2,40x6 m)", "paneles (2,40x6 m)"),
    "malla_electrosoldada_42mm_m2": _P(14.4, "panel (2,40x6 m)", "paneles (2,40x6 m)"),
    "alambre_negro_kg": _P(25.0, "rollo (25 kg)", "rollos (25 kg)", "kg", "kg"),
    "aislante_termico_m2": _P(20.0, "rollo (20 m²)", "rollos (20 m²)"),
    "film_polietileno_200mic_m2": _P(100.0, "rollo (100 m²)", "rollos (100 m²)"),
    "chapa_galvanizada_c25_m2": _P(5.5, "chapa (1,10x5 m)", "chapas (1,10x5 m)"),
    "hidrofugo_quimico_litros": _P(20.0, "bidón (20 L)", "bidones (20 L)", "litro", "litros"),
    "tornillo_autoperforante_u": _P(100.0, "caja (100 u.)", "cajas (100 u.)"),
}

class AssignedPresetProjectionInput(Protocol):
    """Minimal assigned preset contract for consumed-vs-total material projection."""
    preset_category: str | None
    calculated_materials: MaterialCalculationResult | None


def format_commercial_presentation(material_key: str, gross_quantity: float) -> str:
    """Convert gross quantity into rounded-up Argentine corralón commercial units."""
    if gross_quantity <= 0:
        return "-"
    spec = COMMERCIAL_PACKAGING.get(material_key.strip().lower())
    if spec is None:
        return "-"
    packs = math.ceil(round(gross_quantity, 6) / spec.pack_size)
    pack_label = spec.singular if packs == 1 else spec.plural
    if gross_quantity < spec.pack_size and spec.unit_singular and spec.unit_plural:
        units = math.ceil(round(gross_quantity, 6))
        unit_label = spec.unit_singular if units == 1 else spec.unit_plural
        base_pack = spec.singular.split(" ", maxsplit=1)[0]
        return f"{units} {unit_label} (< 1 {base_pack})"
    return f"{packs} {pack_label}"


def build_preset_calculation(
    preset: PresetBase, estimated_quantity: float, custom_waste: float | None
) -> MaterialCalculationResult:
    """Calculate rounded net/gross materials, 12m bars, and 14.4 m2 panels for one preset."""
    waste = custom_waste if custom_waste is not None else preset.waste_percentage
    raw = calculate_material_consumption(
        preset.model_copy(update={"waste_percentage": waste}), estimated_quantity
    )
    return raw.model_copy(update={"materials": _round_materials_map(raw.materials)})


def _category_progress_fraction(
    category: str | None, grey: Sequence[MilestoneScheduleInput]
) -> float:
    idx = CATEGORY_TO_OBRA_GRIS_INDEX.get(category or "")
    return _milestone_fraction(grey[idx]) if idx is not None and idx < len(grey) else 0.0

def summarize_project_materials(
    presets: Sequence[AssignedPresetProjectionInput],
    milestones: Sequence[MilestoneScheduleInput] = (),
) -> ProjectMaterialsSummary:
    """Consolidate projected totals, estimated consumed quantities, and commercial units."""
    grey = [m for m in milestones if getattr(m, "phase", "obra_gris") != "terminaciones"]
    totals: dict[str, CalculatedMaterialBreakdown] = {}
    consumed_raw: dict[str, float] = {}
    steel_ml: dict[str, float] = {}
    mesh_m2: dict[str, float] = {}
    for item in presets:
        res = item.calculated_materials
        if res is None:
            continue
        _accumulate_totals(res, totals, steel_ml, mesh_m2)
        frac = _category_progress_fraction(item.preset_category, grey)
        for key, mat in res.materials.items():
            consumed_raw[key] = consumed_raw.get(key, 0.0) + (mat.gross_quantity * frac)
    enriched: dict[str, CalculatedMaterialBreakdown] = {}
    for key, raw_item in totals.items():
        gross = _round_quantity(key, raw_item.gross_quantity)
        raw_cons = consumed_raw.get(key, 0.0)
        cons = _round_quantity(key, raw_cons) if raw_cons > 0 else 0.0
        ratio = (raw_cons / raw_item.gross_quantity) * 100.0 if raw_item.gross_quantity > 0 else 0.0
        enriched[key] = CalculatedMaterialBreakdown(
            net_quantity=_round_quantity(key, raw_item.net_quantity),
            gross_quantity=gross, consumed_quantity=min(gross, cons),
            consumed_percentage=round(min(100.0, ratio), 1),
            commercial_presentation=format_commercial_presentation(key, gross),
        )
    return ProjectMaterialsSummary(
        totals=enriched, steel_bars_12m=_build_steel_bars(steel_ml),
        mesh_panels=_build_mesh_panels(mesh_m2),
    )


def _milestone_fraction(milestone: MilestoneScheduleInput) -> float:
    """Return completion fraction in 0.0..1.0 using real progress_percentage."""
    pct = getattr(milestone, "progress_percentage", None)
    if pct is not None and float(pct) > 0.0:
        return min(100.0, float(pct)) / 100.0
    return 1.0 if milestone.status == "completed" else 0.0

def _phase_avg_pct(items: Sequence[MilestoneScheduleInput]) -> float:
    return (sum(_milestone_fraction(m) * 100.0 for m in items) / len(items)) if items else 0.0

def calculate_global_progress(
    milestones: Sequence[MilestoneScheduleInput],
    latest_audit_progress: float | None = None,
    project_type: str = "obra_nueva",
) -> float:
    """Compute global progress from current milestone percentages (60/40 or 50/50)."""
    if not milestones:
        return round(min(100.0, latest_audit_progress or 0.0), 1)
    grey = [m for m in milestones if getattr(m, "phase", "obra_gris") != "terminaciones"]
    finishing = [m for m in milestones if getattr(m, "phase", "obra_gris") == "terminaciones"]
    base_w, fin_w = PHASE_WEIGHTS_BY_PROJECT_TYPE.get(project_type, (0.6, 0.4))
    return round(min(100.0, _phase_avg_pct(grey) * base_w + _phase_avg_pct(finishing) * fin_w), 1)


def resolve_milestone_progress_sync(
    current_status: str, current_progress: float, current_completed_at: datetime | None,
    status_in: str | None, progress_in: float | None,
    completed_at_in: datetime | None, has_completed_at: bool,
) -> tuple[str | None, float | None, datetime | None, bool]:
    """Synchronize milestone status, progress_percentage, and completed_at deterministically."""
    if progress_in is not None:
        pct = round(progress_in, 2)
        if pct >= 100.0:
            base_dt = completed_at_in if has_completed_at else current_completed_at
            return ("completed", 100.0, base_dt or datetime.now(tz=UTC), True)
        return ("in_progress" if pct > 0.0 else "pending", pct, None, True)
    if status_in == "completed":
        base_dt = completed_at_in if has_completed_at else current_completed_at
        return ("completed", 100.0, base_dt or datetime.now(tz=UTC), True)
    if status_in == "pending":
        return ("pending", 0.0, None, True)
    if status_in == "in_progress":
        next_pct = 50.0 if current_progress >= 100.0 else None
        return ("in_progress", next_pct, None, True)
    if has_completed_at:
        dt = (completed_at_in or datetime.now(tz=UTC)) if current_status == "completed" else None
        return (None, None, dt, True)
    return (None, None, None, False)
