"""Standard Argentine residential construction milestone templates (Obra nueva & Remodelación)."""

from dataclasses import dataclass
from typing import Literal

ValidationType = Literal["ai_visual", "manual_checklist"]
MilestonePhase = Literal["obra_gris", "terminaciones"]
ProjectType = Literal["obra_nueva", "remodelacion"]


@dataclass(frozen=True)
class MilestoneTemplateItem:
    """Percentage-based blueprint for a default construction milestone."""

    key: str
    name: str
    percentage: int
    validation_type: ValidationType
    phase: MilestonePhase = "obra_gris"
    depends_on_key: str | None = None


@dataclass(frozen=True)
class ScaledMilestoneSpec:
    """Concrete milestone creation specification scaled to a project's target_days."""

    key: str
    name: str
    target_day: int
    validation_type: ValidationType
    phase: MilestonePhase = "obra_gris"
    depends_on_key: str | None = None


_M = MilestoneTemplateItem

DEFAULT_MILESTONE_TEMPLATE: tuple[MilestoneTemplateItem, ...] = (
    _M("foundations", "Replanteo y fundaciones", 12, "ai_visual", "obra_gris", None),
    _M(
        "structure_masonry", "Estructura y mampostería portante", 32,
        "ai_visual", "obra_gris", "foundations",
    ),
    _M("roofing", "Cubierta y techos", 42, "ai_visual", "obra_gris", "structure_masonry"),
    _M(
        "hidden_installations", "Instalaciones ocultas", 48,
        "manual_checklist", "obra_gris", "roofing",
    ),
    _M("subfloors", "Contrapisos y carpetas", 54, "ai_visual", "obra_gris", "hidden_installations"),
    _M("plastering", "Revoques", 60, "ai_visual", "obra_gris", "subfloors"),
    _M("ceilings", "Cielorrasos", 68, "manual_checklist", "terminaciones", "plastering"),
    _M("openings", "Aberturas", 76, "manual_checklist", "terminaciones", "ceilings"),
    _M(
        "flooring_tiling", "Pisos y revestimientos cerámicos", 84,
        "manual_checklist", "terminaciones", "openings",
    ),
    _M(
        "painting_cladding", "Pintura interior y revestimiento exterior", 92,
        "manual_checklist", "terminaciones", "flooring_tiling",
    ),
    _M(
        "fixtures_electrical", "Artefactos, griferías y electricidad final", 100,
        "manual_checklist", "terminaciones", "painting_cladding",
    ),
)

REMODELACION_MILESTONE_TEMPLATE: tuple[MilestoneTemplateItem, ...] = (
    _M("demolition", "Demolición y retiro de escombros", 12, "manual_checklist", "obra_gris", None),
    _M(
        "masonry_partitions", "Albañilería y tabiquería", 25,
        "manual_checklist", "obra_gris", "demolition",
    ),
    _M(
        "services_installations", "Instalaciones y servicios", 38,
        "manual_checklist", "obra_gris", "masonry_partitions",
    ),
    _M(
        "plastering_screeds", "Revoques y carpetas", 50,
        "manual_checklist", "obra_gris", "services_installations",
    ),
    _M(
        "ceilings_finishing", "Cielorrasos y enlucidos", 60,
        "manual_checklist", "terminaciones", "plastering_screeds",
    ),
    _M(
        "flooring_tiling", "Pisos y revestimientos", 70,
        "manual_checklist", "terminaciones", "ceilings_finishing",
    ),
    _M("openings", "Aberturas", 80, "manual_checklist", "terminaciones", "flooring_tiling"),
    _M("painting", "Pintura", 90, "manual_checklist", "terminaciones", "openings"),
    _M(
        "fixtures_electrical", "Artefactos, griferías y electricidad final", 100,
        "manual_checklist", "terminaciones", "painting",
    ),
)

MILESTONE_TEMPLATES_BY_PROJECT_TYPE: dict[ProjectType, tuple[MilestoneTemplateItem, ...]] = {
    "obra_nueva": DEFAULT_MILESTONE_TEMPLATE,
    "remodelacion": REMODELACION_MILESTONE_TEMPLATE,
}


def scale_target_day(target_days: int, percentage: int) -> int:
    """Scale a milestone percentage into a positive target_day integer."""
    if target_days <= 0:
        raise ValueError("target_days must be greater than zero.")
    return max(1, round((target_days * percentage) / 100))


def build_default_milestones(
    target_days: int, project_type: ProjectType = "obra_nueva"
) -> list[ScaledMilestoneSpec]:
    """Generate the scaled standard milestones for the given project_type."""
    template = MILESTONE_TEMPLATES_BY_PROJECT_TYPE[project_type]
    return [
        ScaledMilestoneSpec(
            key=item.key,
            name=item.name,
            target_day=scale_target_day(target_days, item.percentage),
            validation_type=item.validation_type,
            phase=item.phase,
            depends_on_key=item.depends_on_key,
        )
        for item in template
    ]
