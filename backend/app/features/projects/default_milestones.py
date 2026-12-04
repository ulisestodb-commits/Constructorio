"""Standard Argentine traditional construction milestone template."""

from dataclasses import dataclass
from typing import Literal

ValidationType = Literal["ai_visual", "manual_checklist"]
MilestonePhase = Literal["obra_gris", "terminaciones"]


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


DEFAULT_MILESTONE_TEMPLATE: tuple[MilestoneTemplateItem, ...] = (
    MilestoneTemplateItem(
        key="foundations", name="Replanteo y cimientos", percentage=12,
        validation_type="ai_visual", depends_on_key=None,
    ),
    MilestoneTemplateItem(
        key="structure", name="Estructura", percentage=26,
        validation_type="ai_visual", depends_on_key="foundations",
    ),
    MilestoneTemplateItem(
        key="masonry", name="Mampostería", percentage=38,
        validation_type="ai_visual", depends_on_key="structure",
    ),
    MilestoneTemplateItem(
        key="roofing", name="Cubierta y techos", percentage=48,
        validation_type="ai_visual", depends_on_key="masonry",
    ),
    MilestoneTemplateItem(
        key="installations_subfloors", name="Instalaciones y contrapisos", percentage=54,
        validation_type="manual_checklist", depends_on_key="roofing",
    ),
    MilestoneTemplateItem(
        key="plastering_screeds", name="Revoques y carpetas", percentage=60,
        validation_type="ai_visual", depends_on_key="installations_subfloors",
    ),
    MilestoneTemplateItem(
        key="openings_carpentry", name="Aberturas y carpintería", percentage=70,
        validation_type="manual_checklist", phase="terminaciones",
        depends_on_key="plastering_screeds",
    ),
    MilestoneTemplateItem(
        key="flooring_tiling", name="Pisos y revestimientos", percentage=82,
        validation_type="manual_checklist", phase="terminaciones",
        depends_on_key="openings_carpentry",
    ),
    MilestoneTemplateItem(
        key="final_installations", name="Terminación de instalaciones", percentage=92,
        validation_type="manual_checklist", phase="terminaciones", depends_on_key="flooring_tiling",
    ),
    MilestoneTemplateItem(
        key="painting_handover", name="Pintura y entrega final", percentage=100,
        validation_type="manual_checklist", phase="terminaciones",
        depends_on_key="final_installations",
    ),
)


def scale_target_day(target_days: int, percentage: int) -> int:
    """Scale a milestone percentage into a positive target_day integer."""
    if target_days <= 0:
        raise ValueError("target_days must be greater than zero.")
    return max(1, round((target_days * percentage) / 100))


def build_default_milestones(target_days: int) -> list[ScaledMilestoneSpec]:
    """Generate the 10 turnkey standard milestones scaled to the project's target_days."""
    return [
        ScaledMilestoneSpec(
            key=item.key,
            name=item.name,
            target_day=scale_target_day(target_days, item.percentage),
            validation_type=item.validation_type,
            phase=item.phase,
            depends_on_key=item.depends_on_key,
        )
        for item in DEFAULT_MILESTONE_TEMPLATE
    ]
