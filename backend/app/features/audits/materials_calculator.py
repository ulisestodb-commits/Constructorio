"""Per-category progress delta calculation, monotonicity, and material rounding."""

import math
from datetime import date

from app.features.audits import schemas as s
from app.features.presets import schemas as ps
from app.features.presets.service import (
    COMMERCIAL_BAR_LENGTH_METERS,
    COMMERCIAL_MESH_PANEL_M2,
    calculate_material_consumption,
)
from app.integrations.gemini_vision import PRESET_CATEGORY_KEYS, normalize_category_progress

OBRA_GRIS_WEIGHTS: dict[str, float] = {
    "foundations": 0.12, "structure": 0.14, "masonry": 0.12,
    "roofing": 0.10, "subfloors": 0.06, "plastering": 0.06,
}


def calculate_obra_gris_progress(category_progress: dict[str, float]) -> float:
    """Compute deterministic global progress over Obra Gris (max 60.0%) weighted by category."""
    normalized = normalize_category_progress(category_progress)
    weighted = sum(normalized[cat] * weight for cat, weight in OBRA_GRIS_WEIGHTS.items())
    return round(weighted, 1)


def apply_monotonic_progress(
    prev_progress: dict[str, float], ai_progress: dict[str, float]
) -> dict[str, float]:
    """Ensure each category retains at least its previously consolidated progress."""
    prev_norm = normalize_category_progress(prev_progress)
    ai_norm = normalize_category_progress(ai_progress)
    return {cat: round(max(prev_norm[cat], ai_norm[cat]), 2) for cat in PRESET_CATEGORY_KEYS}


def _is_discrete_material(material_key: str) -> bool:
    """Return True for discrete unit materials (bags or units) requiring ceiling rounding."""
    lowered = material_key.lower()
    return lowered.endswith("_u") or "_bolsa" in lowered


def _round_quantity(material_key: str, value: float) -> float:
    """Round discrete units up via math.ceil and continuous quantities to 2 decimals."""
    if _is_discrete_material(material_key):
        return float(math.ceil(round(value, 6)))
    return round(value, 2)


def _round_materials_map(
    raw: dict[str, ps.CalculatedMaterialBreakdown],
) -> dict[str, ps.CalculatedMaterialBreakdown]:
    """Apply unit-aware rounding to net and gross material quantities."""
    return {
        key: ps.CalculatedMaterialBreakdown(
            net_quantity=_round_quantity(key, item.net_quantity),
            gross_quantity=_round_quantity(key, item.gross_quantity),
        )
        for key, item in raw.items()
    }


def _accumulate_totals(
    res: ps.MaterialCalculationResult,
    totals: dict[str, ps.CalculatedMaterialBreakdown],
    steel_ml: dict[str, float],
    mesh_m2: dict[str, float],
) -> None:
    """Accumulate raw preset material breakdowns, steel lengths, and mesh areas."""
    for key, mat in res.materials.items():
        prev = totals.get(key)
        totals[key] = ps.CalculatedMaterialBreakdown(
            net_quantity=round((prev.net_quantity if prev else 0.0) + mat.net_quantity, 6),
            gross_quantity=round((prev.gross_quantity if prev else 0.0) + mat.gross_quantity, 6),
        )
    for key, bar_req in res.steel_bars_12m.items():
        steel_ml[key] = steel_ml.get(key, 0.0) + bar_req.total_ml
    for key, mesh_req in res.mesh_panels.items():
        mesh_m2[key] = mesh_m2.get(key, 0.0) + mesh_req.total_m2


def _build_steel_bars(steel_ml: dict[str, float]) -> dict[str, ps.SteelBarRequirement]:
    """Convert accumulated linear meters into 12m commercial steel bar requirements."""
    return {
        key: ps.SteelBarRequirement(
            total_ml=round(ml, 2),
            commercial_bars_12m=math.ceil(round(ml, 6) / COMMERCIAL_BAR_LENGTH_METERS),
        )
        for key, ml in steel_ml.items()
    }


def _build_mesh_panels(mesh_m2: dict[str, float]) -> dict[str, ps.MeshPanelRequirement]:
    """Convert accumulated mesh areas into commercial 14.4 m2 (2.40 x 6 m) panels."""
    return {
        key: ps.MeshPanelRequirement(
            total_m2=round(area, 2),
            commercial_panels=math.ceil(round(area, 6) / COMMERCIAL_MESH_PANEL_M2),
        )
        for key, area in mesh_m2.items()
    }


def calculate_justified_materials(
    recipes: list[s.ProjectPresetRecipe],
    previous_progress: float,
    new_progress: float,
    previous_category_progress: dict[str, float] | None = None,
    new_category_progress: dict[str, float] | None = None,
) -> s.AuditMaterialsSummary:
    """Scale each project preset solely by its category delta and omit zero-delta presets."""
    delta_pct = round(max(0.0, new_progress - previous_progress), 2)
    prev_cats = normalize_category_progress(previous_category_progress or {})
    new_cats = normalize_category_progress(new_category_progress or {})
    cat_deltas = {
        cat: round(max(0.0, new_cats[cat] - prev_cats[cat]), 2) for cat in PRESET_CATEGORY_KEYS
    }
    by_preset: list[ps.MaterialCalculationResult] = []
    totals: dict[str, ps.CalculatedMaterialBreakdown] = {}
    steel_ml: dict[str, float] = {}
    mesh_m2: dict[str, float] = {}
    for item in recipes:
        delta_cat = cat_deltas.get(item.preset.category, 0.0) / 100.0
        scaled_qty = round(item.estimated_quantity * delta_cat, 4)
        if delta_cat <= 0 or scaled_qty <= 0:
            continue
        custom = item.custom_waste_percentage
        waste = custom if custom is not None else item.preset.waste_percentage
        res = calculate_material_consumption(
            item.preset.model_copy(update={"waste_percentage": waste}), scaled_qty
        )
        _accumulate_totals(res, totals, steel_ml, mesh_m2)
        by_preset.append(res.model_copy(update={"materials": _round_materials_map(res.materials)}))
    return s.AuditMaterialsSummary(
        progress_delta_percentage=delta_pct,
        category_progress=new_cats,
        category_deltas=cat_deltas,
        by_preset=by_preset,
        totals=_round_materials_map(totals),
        steel_bars_12m=_build_steel_bars(steel_ml),
        mesh_panels=_build_mesh_panels(mesh_m2),
    )


def find_previous_completed_audit(
    audits: list[s.AuditResponse], target: s.AuditResponse, target_date: date
) -> s.AuditResponse | None:
    """Return the latest completed audit chronologically preceding target at target_date."""
    candidates = [
        a for a in audits
        if a.status == "completed" and a.id != target.id
        and ((a.audit_date or a.created_at.date()), a.created_at)
        < (target_date, target.created_at)
    ]
    candidates.sort(key=lambda a: (a.audit_date or a.created_at.date(), a.created_at))
    return candidates[-1] if candidates else None


def build_audit_update_record(
    audit: s.AuditResponse,
    payload: s.AuditUpdateRequest,
    previous: s.AuditResponse | None,
    recipes: list[s.ProjectPresetRecipe],
) -> tuple[s.AuditUpdateRecord, dict[str, float]]:
    """Recalculate progress and material deltas after an architect edits an audit."""
    target_date = payload.audit_date or audit.audit_date or audit.created_at.date()
    merged = normalize_category_progress(audit.calculated_materials_json.category_progress)
    if payload.category_progress is not None:
        merged.update(payload.category_progress)
    prev_cats = previous.calculated_materials_json.category_progress if previous else None
    prev_global = (
        previous.progress_percentage
        if previous and previous.progress_percentage is not None
        else 0.0
    )
    global_pct = calculate_obra_gris_progress(merged)
    materials = calculate_justified_materials(
        recipes, prev_global, global_pct,
        previous_category_progress=prev_cats, new_category_progress=merged,
    )
    observations = (
        payload.ai_summary.strip()
        if payload.ai_summary is not None
        else (audit.ai_observations or "")
    )
    record = s.AuditUpdateRecord(
        audit_date=target_date,
        previous_audit_id=previous.id if previous else None,
        progress_percentage=global_pct,
        ai_observations=observations,
        calculated_materials_json=materials,
    )
    return record, merged
